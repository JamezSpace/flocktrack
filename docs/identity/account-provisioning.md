# Account provisioning: locking, states and indexes

[Identity documentation](README.md)

## Why `locked_by` and `locked_until` exist

A provisioning operation may be picked up by more than one backend instance. Without coordination, both instances could try to create the same account.

- `locked_by` identifies the executor that claimed the operation.
- `locked_until` records when that claim expires.

Together, they form a temporary lock called a lease.

If an executor crashes, another executor can reclaim the operation after the lease expires instead of leaving it stuck forever.

The repository must claim operations atomically, renew leases when necessary and check ownership before updating operations.

A lease alone cannot stop an expired executor from continuing an external Firebase request. Therefore, external operations must also be idempotent and reconciled before compensation.

## Provisioning state transitions

These states describe the provisioning operation, not the user's account status.

| State | Meaning |
| --- | --- |
| `PENDING` | The request has been saved but execution has not started. |
| `PROCESSING` | An executor has claimed the operation and is working on it. |
| `RECOVERY_REQUIRED` | An error or uncertain outcome requires investigation or another attempt. |
| `COMPLETED` | The Firebase account and PostgreSQL identity have been successfully provisioned, and the initial invitation delivery record has been persisted. |
| `COMPENSATED` | Partial changes have been safely reversed. |
| `FAILED` | Automatic recovery has stopped; manual investigation is required. |

Typical transitions:

```text
PENDING
   |
   v
PROCESSING ---------> COMPLETED
   |
   +----------------> COMPENSATED
   |
   +----------------> FAILED
   |
   v
RECOVERY_REQUIRED
   |
   v
PROCESSING (retry)
```

An expired `PROCESSING` lease can also be reclaimed without changing its status.

Recovery should first determine what actually succeeded before retrying or reversing an operation.

A failed database lookup is not proof that an identity does not exist.

`COMPLETED` and `COMPENSATED` end the operation. `FAILED` stops automatic retries but does not guarantee that the system is consistent.

Invitation email delivery is tracked separately from provisioning completion.

## Database indexes

### `provisioning_active_email_unique`

Prevents more than one unresolved provisioning operation for the same email address, regardless of letter casing.

It covers:

- `PENDING`
- `PROCESSING`
- `RECOVERY_REQUIRED`
- `FAILED`

`FAILED` is included because an unresolved operation may still have an orphaned Firebase account.

A new invitation should not proceed until the previous operation is resolved.

The unique email index on `identity.users` is still required because this index only prevents duplicate unresolved provisioning operations, not duplicate user accounts.

### `provisioning_retry_idx`

Indexes `next_retry_at` for `PENDING` and `RECOVERY_REQUIRED` operations.

It helps the recovery executor quickly find operations that are due for execution or retry without scanning the entire table.

### `provisioning_expired_lock_idx`

Indexes `locked_until` for `PROCESSING` operations.

It helps the recovery executor quickly find operations whose leases have expired, such as those abandoned after a crash.

## Repository implementation

### Operation eligibility

Not every provisioning operation is available for execution.

The repository uses an eligibility condition to determine which operations can be claimed.

| Status | When it can be claimed |
| --- | --- |
| `PENDING` | Its scheduled execution time has arrived. |
| `RECOVERY_REQUIRED` | Its scheduled retry time has arrived. |
| `PROCESSING` | Its existing lease has expired. |
| `COMPLETED` | Never. |
| `COMPENSATED` | Never. |
| `FAILED` | Never automatically. |

This means a separate process is not required to reset expired `PROCESSING` operations. Another executor can reclaim them directly.

### `claim()` and `claimNext()`

Both methods acquire ownership of a provisioning operation, but they serve different purposes.

#### `claim()`

Claims a specific operation using its ID.

For example, when an administrator invites a user, the application creates a provisioning operation and immediately attempts to claim it for execution.

```text
Administrator invites user
          |
          v
Create provisioning operation
          |
          v
Claim operation by ID
          |
          v
Execute provisioning
```

#### `claimNext()`

Finds and claims the next eligible operation without requiring its ID beforehand.

This is useful for background recovery, where the executor periodically checks for unfinished operations.

```text
Recovery executor starts
          |
          v
Find next eligible operation
          |
          v
Claim operation
          |
          v
Execute provisioning
```

Both methods should use the same provisioning execution logic after claiming an operation.

### Atomic claiming

Atomic claiming means checking whether an operation is available and acquiring ownership of it as one indivisible database action.

Consider two executors attempting to claim the same operation.

Without atomic claiming:

1. Executor A checks whether the operation is available.
2. Executor B checks whether the operation is available.
3. Both discover that it is available.
4. Both attempt to claim and execute it.

This creates a race condition.

With atomic claiming, PostgreSQL coordinates the competing updates so that only one executor successfully acquires the available operation.

The other executor receives no claimed operation.

### `FOR UPDATE SKIP LOCKED`

This is a PostgreSQL feature used when selecting the next available operation.

`FOR UPDATE` temporarily locks the selected database row so that another transaction cannot acquire a conflicting lock on that row.

`SKIP LOCKED` tells PostgreSQL to skip rows that are already locked instead of waiting for them to become available.

For example, suppose three operations are available:

| Operation | Executor |
| --- | --- |
| Operation 1 | Executor A |
| Operation 2 | Executor B |
| Operation 3 | Available |

If Executor A is currently claiming Operation 1, Executor B can skip that locked row and claim Operation 2.

This allows multiple executors to process different operations concurrently without unnecessarily waiting for one another.

The selection and update are performed within a single SQL statement to make claiming atomic.

The database row lock is temporary and ends when the transaction ends. The lease recorded in `locked_by` and `locked_until` continues to represent ownership after that transaction has ended.

## Lease management

### Acquiring a lease

When an executor successfully claims an operation:

- Its status becomes `PROCESSING`.
- `locked_by` is set to the executor's identifier.
- `locked_until` is set to the lease expiration time.
- `attempt_count` is incremented.
- `next_retry_at` is cleared.

The executor now owns the current attempt for a limited period.

### Renewing a lease

An operation may take longer than its original lease duration.

For example, an executor may acquire a lease for 30 seconds, but Firebase may take longer than expected to respond.

The executor can renew its lease before it expires to maintain ownership.

A lease can only be renewed by the executor that currently owns it, and only while that lease remains valid.

An expired lease cannot be renewed. The operation must be claimed again.

### Lease expiration

If an executor crashes or becomes unresponsive, it may never explicitly release its lease.

However, because the lease has an expiration time, another executor can eventually reclaim the operation.

This prevents operations from remaining permanently stuck in `PROCESSING`.

Lease expiration does not necessarily mean the previous executor has stopped working. It only means that its ownership is no longer valid.

### Releasing a lease

Whenever an operation leaves `PROCESSING`, both lease fields are cleared:

```text
locked_by = NULL
locked_until = NULL
```

This applies when an operation becomes:

- `COMPLETED`
- `RECOVERY_REQUIRED`
- `COMPENSATED`
- `FAILED`

An operation that is no longer being processed should not retain an active lease.

### Why `attempt_count` is important

Besides recording how many times an operation has been claimed, `attempt_count` helps distinguish current execution attempts from previous ones.

Consider the following situation:

1. Executor A claims an operation. Its attempt count becomes 1.
2. Executor A becomes unresponsive.
3. Its lease expires.
4. Executor B reclaims the operation. Its attempt count becomes 2.
5. Executor A unexpectedly resumes and attempts to update the operation.

Executor A should no longer be allowed to update the operation because it belongs to an outdated attempt.

The repository checks the attempt count alongside the executor's identifier before accepting an update.

Even if the same executor identifier is reused, the attempt count distinguishes the old claim from the new one.

This technique is called fencing. In this system, `attempt_count` acts as a fencing token for database updates.

### Ownership verification

Before renewing a lease or changing an operation's state, the repository verifies that:

- The operation ID matches.
- The executor's identifier matches `locked_by`.
- The attempt count matches.
- The operation is still `PROCESSING`.
- The lease has not expired.

The SQL condition looks like this:

```sql
WHERE id = $1
    AND locked_by = $2
    AND attempt_count = $3
    AND status = 'PROCESSING'
    AND locked_until > clock_timestamp()
```

If any of these conditions are not satisfied, the update is rejected.

This prevents an outdated executor from modifying the provisioning operation after losing ownership.

## State transition methods

Instead of exposing a generic `updateStatus()` method, the repository provides methods that express specific intentions.

| Method | Purpose |
| --- | --- |
| `markCompleted()` | Records successful provisioning. |
| `markRecoveryRequired()` | Records an error and schedules another attempt. |
| `markCompensated()` | Records that partial changes have been safely reversed. |
| `markFailed()` | Stops automatic recovery and records the failure. |

Each method updates the status and its associated fields together.

For example, `markRecoveryRequired()` updates the status, records the error, schedules the next retry and releases the lease.

This reduces the possibility of leaving an operation in an inconsistent state.

### Why state transition methods return a boolean

A state transition method can have three different outcomes:

- `true`: The database accepted the update.
- `false`: No matching row was updated, possibly because the executor lost ownership.
- An exception: A database or infrastructure error occurred.

These outcomes are different and should not be treated the same way.

Losing ownership is not necessarily a system failure. Another executor may have already reclaimed the operation.

A database exception, however, may mean that the application cannot determine whether an update succeeded.

The provisioning service must handle these situations appropriately.

## Database time functions

### `now()` versus `clock_timestamp()`

PostgreSQL provides different functions for retrieving the current time.

`now()` returns the time at which the current transaction started.

`clock_timestamp()` returns the actual current time when the function is called.

For example, suppose a transaction starts at 10:00:00 and runs for 20 seconds.

| Function | Time returned after 20 seconds |
| --- | --- |
| `now()` | 10:00:00 |
| `clock_timestamp()` | 10:00:20 |

For lease expiration and ownership verification, the actual current time is required.

Otherwise, a long-running transaction could incorrectly treat an expired lease as valid because it is still using its starting time.

This is why the provisioning repository uses `clock_timestamp()` for lease-related operations.

## Database connections and transactions

### Why the repository accepts `Pool | PoolClient`

The provisioning repository can receive either a PostgreSQL `Pool` or a `PoolClient` through its constructor.

```typescript
constructor(
    private readonly db: Pool | PoolClient
) {}
```

A `Pool` manages multiple database connections and automatically provides a connection when a query needs to be executed.

A `PoolClient` represents one specific connection acquired from the pool.

When a repository receives a `Pool`, its queries can be executed independently.

```typescript
const repository = new ProvisioningRepository(pool);
```

When it receives a `PoolClient` belonging to an active transaction, its queries participate in that transaction.

```typescript
await transactionManager.withTransaction(async (client) => {
    const repository = new ProvisioningRepository(client);
    // Repository queries participate in this transaction.
});
```

This allows the same repository implementation to support both independent queries and transactional operations without duplicating code.

### Why provisioning completion requires a transaction

After the Firebase account has been created, the following PostgreSQL
operations must succeed together:

1. Create the user's identity.
2. Assign the user's roles.
3. Create the initial invitation delivery record with a `PENDING` status.
4. Mark the provisioning operation as `COMPLETED`.

If any of these operations fail, the others should be rolled back.

For example, if the user's identity is created but the invitation
delivery record cannot be created, the database transaction should
be rolled back.

This ensures that a newly provisioned pending account has a corresponding initial invitation delivery record. Reconciliation of an already active identity may not need a new invitation.

This also applies when `markCompleted()` returns `false` because
the executor has lost ownership.

The service must explicitly cause the transaction to roll back
in that situation.

All participating repositories must use the same `PoolClient`.

Neither Firebase nor the email delivery provider participates
in this PostgreSQL transaction.

Any Firebase changes that have already succeeded must be handled
through reconciliation and recovery.

The invitation email itself must not be sent within this transaction.
Only the intention to send the invitation is persisted.

## Important limitations

### Leasing does not protect Firebase directly

The lease and fencing token protect operations performed through PostgreSQL.

Firebase does not know about `locked_by`, `locked_until` or `attempt_count`.

An executor that has lost its lease may still have a Firebase request running.

Therefore, database leasing alone cannot guarantee that an external operation will execute only once.

### Idempotency

An idempotent operation can be attempted multiple times without producing unintended duplicate effects.

For account provisioning, the Firebase UID is generated and saved before attempting to create the Firebase account.

If an executor crashes after creating the Firebase account, the next executor already knows which UID to look for.

It can check whether that account exists and verify that it matches the intended account instead of blindly creating another account.

### Reconciliation

Reconciliation means investigating the actual state of the systems involved before deciding what to do next.

For example, a Firebase request may succeed even though the application never receives its response.

The recovery executor should determine whether:

- The Firebase account exists and matches the intended account.
- The PostgreSQL identity exists.
- The provisioning operation has already been completed.
- The initial invitation record exists when a pending identity needs one.

Only after establishing the actual state should it decide whether to continue, retry or compensate.

A failed lookup must not be interpreted as confirmation that an account does not exist.

### Compensation

Compensation means safely reversing changes that have already succeeded when an operation cannot be completed.

For example, deleting an orphaned Firebase account may be a form of compensation.

However, compensation must not be performed blindly.

An outdated executor could still be completing an external request, or a database transaction may have succeeded without the application receiving confirmation.

Forward recovery, which means continuing an unfinished operation towards successful completion, should be preferred where possible.

If safe compensation cannot be guaranteed, the operation should be marked as `FAILED` for manual investigation.

## Important distinction

The database table, indexes and repository make recovery possible, but they do not perform recovery themselves.

The repository provides the mechanisms for:

- Creating provisioning operations.
- Claiming operations atomically.
- Reclaiming expired leases.
- Renewing leases.
- Verifying ownership.
- Enforcing valid state transitions.
- Recording errors and scheduling retries.

The application service is responsible for deciding when and how to use these mechanisms.

## Provisioning service execution

The application service creates a durable operation with a predetermined Firebase UID, then attempts to claim it. The executor uses a 30-second lease, renewed approximately every 10 seconds. Before persistence it verifies ownership again inside the completion transaction.

Firebase lookup and creation are reconciled using the predetermined UID and normalized email. Existing PostgreSQL identities must match the intended UID, email, names, roles and eligible account status. A lookup failure is not treated as absence. If a completion acknowledgement is uncertain, the service checks the persisted operation and identity before deciding the outcome.

Transient failures schedule exponential backoff (starting at one second); permanent failures or exhausted attempts stop automatic retry. The configured maximum is five ordinary attempts. If an expired lease is reclaimed after the limit, the service may reconcile existing records but must not create missing accounts or identities; unresolved cases require manual investigation. Forward recovery is preferred; destructive automatic compensation is not implemented. `recoverNext()` claims and executes eligible operations, but no scheduler invokes it automatically yet. Recovery completion can leave an invitation awaiting delivery.


## Where provisioning ends

The initial invitation record is saved in the completion transaction, but the email is sent separately after commit. A delivery failure does not undo provisioning. See [Invitation delivery](invitation-delivery.md).

A normal invitation requires an active actor with the invite permission and appropriate role-assignment authority. The first administrator is created through a trusted SYSTEM operation; see [Administrator bootstrap](administrator-bootstrap.md).

## Recovery scheduling

`recoverNext()` is implemented, but there is no automatic scheduler yet. Choose cron, a hosting-provider scheduled job or a worker during deployment. This is a production prerequisite. Until then operations may remain unfinished unless recovery is explicitly invoked. A durable acceptance response should carry the operation ID; verify that recorded retryable failures also return 202 rather than a misleading generic failure.
