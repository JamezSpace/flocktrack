# Roles, permissions and centralized authorization

[Identity documentation](README.md)

Permissions and capabilities are treated as one concept, consistently named permissions. Users receive roles, roles receive permissions, and effective permissions are the distinct union of permissions granted by the user's roles. There are no direct user-permission assignments or implicit administrator bypasses.

Migration `006_create_permissions.sql` creates `identity.permissions` and `identity.role_permissions`. Permission codes follow `<domain>.<resource>.<action>`. The mapping has a composite primary key and foreign keys. Migration `007_seed_identity_permissions.sql` explicitly assigns the initial permissions to ADMIN.

| Permission | Protected operation |
| --- | --- |
| `identity.users.invite` | `inviteUser()` |
| `identity.invitations.read` | `getInvitationStatus()` |
| `identity.invitations.resend` | `resendInvitation()` |

Permission mappings are managed through migrations for now. Additional domain permissions are introduced alongside their corresponding business operations; see the People authorization extension below.

The identity repository resolves permission codes alongside roles, deduplicating permissions inherited through multiple roles. `/me` exposes `permissions`, replacing the former `capabilities` placeholder. Pending users may have assigned permissions but cannot exercise them.

### Centralized authorization

`domain/authorization.policy.ts` evaluates permissions and role-assignment restrictions. `application/authorization.guard.ts` enforces permission decisions using `IdentityAccessDenied`, mapped to HTTP 403. All three protected invitation operations require an active requester and the corresponding permission. Inviting an administrator additionally requires the ADMIN role. This is a role-assignment restriction, not a permission bypass.

Authentication is enforced at the presentation boundary; permission enforcement remains in application services so non-HTTP callers do not bypass it. The trusted SYSTEM bootstrap invokes internal provisioning directly. Activation and self-identity resolution use account-state and ownership rules rather than explicit RBAC permissions.

Before delegating invitation permissions to non-admin roles, define a broader role-assignment policy to prevent escalation through privileged roles, including PROFILE_REVIEWER. Frontend visibility controls are not a security boundary.


## Operational roles and organizational appointments

Identity roles are composable collections of application permissions. A physical office within RCF-UI is a separate organizational designation, not an Identity role. Do not seed role codes such as FVCU_HEAD or individual unit-head titles merely because they exist physically.

An organizational appointment can justify the assignment of one or more operational roles, subject to the applicable policy. The authority to manage attendance does not inherently include authority to adjudicate profile modifications.

| Organizational responsibility | Application roles |
| --- | --- |
| FVCU Head | ATTENDANCE_MANAGER + PROFILE_REVIEWER |
| Assigned attendance manager who is not the head | ATTENDANCE_MANAGER |
| FVCU worker carrying out registration and check-in | CHECK_IN_OPERATOR |

PROFILE_REVIEWER is a capability-based role rather than a physical appointment. Under the currently agreed business rule, assign it to the FVCU Head; any future delegation must be authorized by church policy. Assignment and revocation must reflect changes in responsibility. Do not infer physical appointments from Identity roles.

## Current and planned role mappings

After migration 011, the five operational roles are ADMIN, LEADERSHIP, ATTENDANCE_MANAGER, CHECK_IN_OPERATOR and FOLLOW_UP_OFFICER. Attendance managers can share unit attendance reports with unit heads without granting them application access.

Migration 011 removes the unit coordinator role and its assignments without granting replacement access. Review accounts that lose their only role and any unfinished provisioning operations requesting it.

Migrations 006 and 007 establish the Identity permission schema and original three ADMIN permissions, verified on the live first-administrator path.

Migration 010 introduces PROFILE_REVIEWER and People permissions, using the same Identity permission schema. The separation is deliberate:

| Operational role | People authorization |
| --- | --- |
| CHECK_IN_OPERATOR | Register, search, read and directly update non-crucial profile fields; create and read accessible change requests; read reference data. |
| ATTENDANCE_MANAGER | Same initial People permissions as CHECK_IN_OPERATOR; no profile-review authority by virtue of this role. |
| PROFILE_REVIEWER | Read accessible profile change requests, adjudicate requests and read applied change history. |
| ADMIN | Read and manage academic/residential reference data; no implicit attendee-profile read or review privileges. |
| LEADERSHIP, FOLLOW_UP_OFFICER | People grants deferred until their use cases and data scopes are defined. |

See [People authorization and profile modifications](../people/profile-change-management.md) for the exact permission codes, domain checks and audit workflow. Workers may read their own requests; reviewers must be able to inspect requests within their authorized review scope. Request and profile access scopes must be enforced in application services rather than assumed from a permission name.

Authorization uses default deny and additive permissions. There is no direct user grant or implicit ADMIN permission bypass.

## Implementation and integration status

As of 24 December 2026, the People schema, profile-change tables and permission migrations (008–010) were reported successfully applied in the local development database. The checked remote staging branch contains migrations through 007; the People migrations have not been independently inspected there. This documentation records the agreed design, not a claim that People application endpoints are implemented.

- Extend the backend RoleCode contract with PROFILE_REVIEWER (lowercase application value profile_reviewer).
- Extend the permission-code contract for the People permissions and keep frontend contracts, validation and repository mapping consistent. Database role codes remain uppercase; the application uses lowercase role codes.
- Verify invitations and role assignment support the new role without granting it unintentionally; existing first-admin protections remain in force.
- Test effective permission union for a user assigned ATTENDANCE_MANAGER and PROFILE_REVIEWER, and deny adjudication for a user assigned only ATTENDANCE_MANAGER.
- Apply authorization in People application services, including active identity checks, request scope, non-crucial versus crucial modifications and the no-self-review rule.
- Keep role assignment restricted to authorized operators; a People permission or an organizational appointment alone must not permit granting privileged roles.

The original administrator /me response and Identity regression tests precede this extension; the new People mappings and authorization workflows require their own verification.
