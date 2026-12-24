# Profile change management and authorization

[People documentation](README.md) | [Identity authorization](../identity/authorization.md)

## Policy

Any authorized FVCU worker may propose corrections to a person's information. Crucial changes require adjudication by the FVCU Head under the current organizational policy. Non-crucial modifications can be applied directly, but every successfully applied modification is auditable.

Identity permissions represent application capabilities, not physical offices. The Head receives ATTENDANCE_MANAGER and PROFILE_REVIEWER; an assigned attendance manager receives ATTENDANCE_MANAGER without review authority. Regular FVCU workers receive CHECK_IN_OPERATOR. PROFILE_REVIEWER is not equivalent to FVCU_HEAD and must be assigned only according to authorized policy; future delegation is not currently assumed.

### Initial field policy

The following is the proposed initial field categorization from the design discussion; validate the precise field rules when implementing the service.

| Field group | Approval required |
| --- | --- |
| First and last names, gender | Yes |
| Phone numbers (including primary selection) | Yes |
| UI affiliation, department, current academic level | Yes |
| Current residence and moves | Yes |
| Middle name, date of birth, email | No |

Treat other changes affecting academic eligibility/status, including matriculation corrections, conservatively as requiring review until an explicit policy defines them. A change request mixing crucial and non-crucial fields should be considered as one proposal rather than partly applied before review. Classification and service/leadership lifecycle transitions will be governed by their own domain operations, not generic profile edits.

## Permission mapping (migration 010)

| Permission | Initial roles |
| --- | --- |
| people.persons.register | CHECK_IN_OPERATOR, ATTENDANCE_MANAGER |
| people.persons.search | CHECK_IN_OPERATOR, ATTENDANCE_MANAGER |
| people.persons.read | CHECK_IN_OPERATOR, ATTENDANCE_MANAGER |
| people.persons.update | CHECK_IN_OPERATOR, ATTENDANCE_MANAGER |
| people.profile_change_requests.create | CHECK_IN_OPERATOR, ATTENDANCE_MANAGER |
| people.profile_change_requests.read | CHECK_IN_OPERATOR, ATTENDANCE_MANAGER, PROFILE_REVIEWER |
| people.profile_change_requests.review | PROFILE_REVIEWER |
| people.profile_change_events.read | PROFILE_REVIEWER |
| people.reference_data.read | CHECK_IN_OPERATOR, ATTENDANCE_MANAGER, ADMIN |
| people.reference_data.manage | ADMIN |

Direct update permission does not authorize crucial changes. Permission resolution is additive across assigned roles. Workers should see their own requests, while reviewers may inspect their authorized review queue. Request scope, review scope, active account status and no-self-review rules must be enforced by application services, not just by API visibility. ADMIN has no implicit profile adjudication or attendee-profile access bypass. The other roles' People permissions are deferred.

## Persistence (migration 009)

- people.persons.profile_version: positive aggregate revision, initially 1; increment on every successful person-profile modification, including child records.
- people.profile_change_requests: target person, base version, proposed JSONB changes, requester, request time, status, reviewer, review time and optional review reason.
- people.profile_change_events: applied modification audit record, person, optional unique request ID, previous/resulting version, actual applied changes, actor and application time.

| Request status | Meaning |
| --- | --- |
| PENDING | Awaiting review; authoritative data remains unchanged. |
| APPROVED | Reviewed and applied in a successful transaction. |
| REJECTED | Reviewed and declined; data remains unchanged. |
| STALE | Found during review to refer to an outdated aggregate version; submit a new reconciled request if appropriate. |

Multiple pending requests are allowed. The database constraints enforce review-state consistency, distinct requester/reviewer, chronology, version increments, a unique audit event per resulting version, and a matching request/person/base version for request-linked events. A nullable request ID permits auditing direct modifications. The service is responsible for valid transitions, permission enforcement, actual atomic application and audit completeness.

## Workflow

1. An authorized worker submits a field-aware modification; validate it, including its proposed values and whether review is required.
2. If it requires approval, store a PENDING request with the current profile version; do not mutate the authoritative records.
3. On adjudication, verify the active reviewer's permission, scope and separation from the requester.
4. Lock the person aggregate and the target request in a consistent order. Verify the request is still PENDING, and compare base_version to profile_version.
5. If stale, mark it STALE with reviewer metadata, without changing the profile. A rejection similarly records the decision without applying the proposal.
6. For approval, validate the proposal against the current domain and database constraints, apply all intended changes, increment the profile revision, insert the audit event and mark the request APPROVED in one transaction.

Direct non-crucial writes use the same aggregate lock, version increment and audit transaction, without creating an approval request. All paths that write a person or owned child records must participate; the parent timestamp should also reflect the aggregate modification. No partial commit is acceptable if applying changes, recording audit or updating request state fails.

This conservative aggregate-version strategy can invalidate a pending request after an unrelated profile change; that is intentional for the initial implementation.

## JSONB and audit policy

Store proposed modifications as a validated field-aware structured object, not arbitrary executable SQL or unrestricted patch keys. Applied changes should represent actual before/after values and can span personal, phone, academic or residential records.

Audit records are intended to be append-only at the application layer and restricted to authorized readers. The audit may contain sensitive personal information: minimize access and logging, and define a retention/access policy before production. These database tables alone do not enforce append-only access or the correctness of arbitrary JSON values.

## Verification pending

Test protected field restrictions, non-crucial direct edits, field validation, reviewer-only decisions, scope, self-review denial, concurrent approvals, stale requests, atomic rollback, audit uniqueness and referential consistency. Verify effective permission resolution and role assignment against the synchronized Identity contracts.
