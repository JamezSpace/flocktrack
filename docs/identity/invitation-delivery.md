# Invitation delivery

[Identity documentation](README.md)

## Relationship between account provisioning and invitation delivery

Account provisioning and invitation delivery are separate operations
with independent responsibilities and lifecycles.

Account provisioning is responsible for establishing a consistent
identity across Firebase and PostgreSQL.

Invitation delivery is responsible for providing the provisioned user
with the information required to set up and access their account.

### Workflow

```text
Administrator invites user
           |
           v
Create provisioning operation
           |
           v
Claim provisioning operation
           |
           v
Create or reconcile Firebase account
           |
           v
BEGIN PostgreSQL transaction
           |
           +-- Create user identity (PENDING)
           |
           +-- Assign user roles
           |
           +-- Create invitation record (PENDING)
           |
           +-- Mark provisioning operation (COMPLETED)
           |
COMMIT PostgreSQL transaction
           |
           v
Account provisioning ends
           |
           v
Invitation delivery begins
           |
           +-- Generate Firebase password setup link
           |
           +-- Send invitation email
           |
           +-- Record delivery outcome
```

### Why the invitation record is created during provisioning

Consider a situation where account provisioning succeeds but the
backend crashes before sending the invitation email.

Without a persistent invitation record, the system may lose the
information that an invitation still needs to be sent.

By creating the invitation record within the provisioning completion
transaction, the system preserves the intention to deliver the
invitation even if the application crashes immediately after committing
the transaction.

This also applies to provisioning operations completed through
background recovery rather than through the original HTTP request.

### Independent state management

The provisioning operation, the user's identity and the invitation
delivery record each have their own status.

| Component | Status | Meaning |
| --- | --- | --- |
| Provisioning operation | `COMPLETED` | The Firebase account and PostgreSQL identity have been established, and the initial invitation record has been persisted. |
| User identity | `PENDING` | The user has not completed account activation. |
| Invitation | `PENDING` | Email delivery has not yet been confirmed. |
| Invitation | `SENT` | The email provider has accepted the invitation email. |
| Invitation | `FAILED` | Email delivery could not be completed or confirmed. |

These states are independent.

For example, the following combination is valid:

```text
Provisioning operation: COMPLETED
User identity:          PENDING
Invitation:             FAILED
```

A failed invitation does not invalidate successful account provisioning.

### Invitation delivery failures

If invitation email delivery fails:

- The Firebase account must not be deleted.
- The PostgreSQL identity must not be deleted.
- The provisioning operation must remain `COMPLETED`.
- The invitation delivery outcome should be recorded independently.
- An active user with the invitation resend permission can resend the invitation.

Invitation delivery failures must not trigger provisioning compensation.

### Deferred invitation recovery mechanisms

The initial invitation delivery implementation deliberately excludes:

- Automatic email retries.
- Persistent email idempotency management.
- Secure persistence of email payloads for identical retries.
- Invitation delivery leases and fencing.
- Automatic background email delivery.

Manual invitation resending is implemented.

This means that duplicate or missed invitation emails remain possible
during network failures, concurrent requests or application crashes.

A timeout does not necessarily mean that the email provider failed
to accept the email.

These limitations are accepted temporarily to avoid introducing
unnecessary complexity during the initial implementation.

The invitation persistence model provides a foundation for introducing
more reliable delivery mechanisms later.



## Delivery record and service

The invitation repository persists a separate record with user ID, initiator, status, provider message ID, attempt count, error and timestamps. The initial record is created in the provisioning transaction for a newly provisioned pending identity.

| Status | Meaning |
| --- | --- |
| `PENDING` | Delivery has not been confirmed. |
| `SENT` | The provider accepted the email; inbox delivery is not guaranteed. |
| `FAILED` | Delivery failed or could not be confirmed. |

The invitation service checks that the target account is pending, atomically begins the first attempt, generates a Firebase password reset link, renders the invitation template and sends it through the provider-independent email service. Resend is the current provider. The invitation ID supplies the provider idempotency key. Password setup links and email payloads are not persisted for replay.

A pending record with a nonzero attempt count can represent an interrupted or uncertain delivery. The same record is not blindly retried. Manual resend creates a new invitation record and setup link, preserving the previous history. Separate resend requests can still produce multiple emails. A provider timeout or a failed database write after acceptance can leave the actual delivery outcome uncertain.


## Repository and delivery safeguards

- `create()` persists a new pending record. `findById()` and `findByUserId()` retrieve the record and history.
- `beginAttempt()` conditionally updates a pending record whose attempt count is zero. Two callers cannot both begin the same record; this is not a full lease mechanism.
- `markSent()` saves the provider message ID and timestamp. `markFailed()` saves a sanitized failure code. Both are guarded by pending status.
- If a database update fails after the provider accepts the email, do not mark the email as a confirmed send failure. Inspect the persisted outcome.

## Shared email infrastructure

The email service contract exposes recipient, subject, text or HTML, optional reply-to and idempotency key, and returns a provider message ID. Resend is injected behind that contract. Configuration is supplied through environment variables; the provider adapter applies a timeout, validates the response and translates errors without exposing credentials. Actual inbox delivery is not proven by provider acceptance.

## Manual resend

`POST /api/identity/users/:userId/invitations/resend` requires an active identity with `identity.invitations.resend`. Only pending accounts qualify. Each resend creates a new record and fresh setup link rather than changing the previous record. The same invitation is not replayed after an uncertain attempt because its original link is not stored. Concurrent distinct resend requests can still cause multiple emails.

Never log setup links or persist them as ordinary plaintext. Bootstrap delivery failures need an operator-side recovery path until the first administrator is active. See [Administrator bootstrap](administrator-bootstrap.md) and [Account activation](account-activation.md).
