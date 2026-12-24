# FlockTrack Identity module

## Purpose

The Identity module manages application accounts, authentication, invitations, activation and authorization. It does not manage church attendees or their organizational appointments; those belong to the [People module](../people/README.md). Application roles describe operational access, not physical offices within the fellowship.

## Documentation

| Document | Responsibility |
| --- | --- |
| [Account provisioning](account-provisioning.md) | Durable operations, PostgreSQL leasing, Firebase reconciliation and recovery. |
| [Invitation delivery](invitation-delivery.md) | Setup links, email provider integration, delivery records and resending. |
| [Account activation](account-activation.md) | Firebase authentication, verified email and account state. |
| [Administrator bootstrap](administrator-bootstrap.md) | Trusted system initiation of the first administrator. |
| [Authorization](authorization.md) | Role-based access control, permissions and enforcement. |

## How the workflows connect

```text
Authorized invitation or trusted SYSTEM bootstrap
    -> Durable provisioning operation
    -> Firebase account + PostgreSQL identity and roles
    -> Initial invitation record (same database transaction)
    -> Email delivery (after commit)
    -> Password setup and email verification
    -> Account activation
    -> Active identity and permission checks
```

Each workflow has its own status. A provisioned account may still be pending activation, and invitation delivery may have failed. Do not confuse these states.

## Architecture

The Identity module uses domain models and policies, application services and contracts, PostgreSQL repositories, HTTP presentation and a module composition root. Shared email infrastructure implements a provider-independent interface. The application pool is owned by Fastify; standalone scripts own their own pool. Transaction-bound repositories share a single database connection.

## HTTP interface

All paths below use the `/api/identity` prefix and authenticated Bearer tokens.

| Method and path | Purpose | Authorization |
| --- | --- | --- |
| `POST /invitations` | Provision and invite a user; 201 when provisioned, 202 when accepted for later execution | Invite users |
| `GET /invitations/:operationId` | Inspect provisioning status | Read invitations |
| `POST /users/:userId/invitations/resend` | Create and send a new invitation | Resend invitations |
| `POST /activate` | Activate own account | Verified matching email and eligible account |
| `GET /me` | Resolve own identity and permissions | Active account |

A successful provisioning response does not guarantee email delivery. A 202 response includes the operation ID for subsequent status checks.

## Implementation and verification status

Identity implementation status is recorded as of 22 December 2026. The People authorization extension was agreed and its migrations were reported successful locally on 24 December 2026; see [Authorization](authorization.md) and the [People module](../people/README.md) for its separate implementation status.

### Implemented

- [x] Provisioning schema, status enum, indexes, lease consistency and repository.
- [x] Atomic claiming, expired lease reclamation, renewal, fencing and state transitions.
- [x] Provisioning service, Firebase reconciliation, transactional completion and forward recovery.
- [x] Recovery execution method (`recoverNext()`).
- [x] Provider-independent email interface, models, errors, Resend implementation, configuration, factory and Fastify plugin.
- [x] Invitation migration, enum, model, repository and transactional initial record creation.
- [x] Invitation template, password setup link generation, delivery service and manual resend.
- [x] Identity module composition, HTTP routes and error mapping.
- [x] USER/SYSTEM initiators and standalone administrator bootstrap.
- [x] Account activation and active identity resolution.
- [x] Permission schema, initial seed and role mappings.
- [x] Permission enum, domain model and effective permission resolution.
- [x] Centralized authorization and administrator assignment restriction.

### Verified

- [x] TypeScript compilation and targeted provisioning regression tests (reported).
- [x] Fastify startup (previously verified).
- [x] Authorization regression suites covering missing permissions, inactive accounts, nonexistent requesters and administrator assignment restrictions (reported).
- [x] Live first-administrator provisioning, invitation receipt, password setup and email verification.
- [x] Live activation: HTTP 200 and active account status.
- [x] Live `/me`: HTTP 200, matching identity, ADMIN role and all three original Identity permissions.
- [ ] Normal administrator-initiated invitation and non-admin denial end-to-end.
- [ ] Live resend and delivery failure scenarios.
- [ ] Full concurrency and failure recovery integration tests.
- [ ] Dedicated transactional invitation creation and rollback verification.

### Deferred and outstanding

- [ ] Automatic provisioning recovery scheduling (required before production deployment).
- [ ] Automatic invitation delivery scheduling and retries.
- [ ] Persistent email idempotency and secure payload replay strategy.
- [ ] Invitation delivery leases, fencing and broader concurrency coordination.
- [ ] Operator recovery for failed bootstrap invitations.
- [ ] Safe automated compensation, if required.
- [ ] Frontend account activation and permission integration.
- [ ] Broader role-assignment policy before delegating invitation authority, including privileged People review permissions.
- [ ] Synchronize the backend and frontend role/permission contracts with migration 010, then verify effective permissions and People authorization.

Recovery scheduling may use server cron, hosting-provider scheduled jobs, dedicated workers or in-process polling. The service and repository remain independent of that choice. Implementation completion and a successful happy path do not establish production readiness.
