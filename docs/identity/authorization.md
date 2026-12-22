# Roles, permissions and centralized authorization

[Identity documentation](README.md)

Permissions and capabilities are treated as one concept, consistently named permissions. Users receive roles, roles receive permissions, and effective permissions are the distinct union of permissions granted by the user's roles. There are no direct user-permission assignments or implicit administrator bypasses.

Migration `006_create_permissions.sql` creates `identity.permissions` and `identity.role_permissions`. Permission codes follow `<domain>.<resource>.<action>`. The mapping has a composite primary key and foreign keys. Migration `007_seed_identity_permissions.sql` explicitly assigns the initial permissions to ADMIN.

| Permission | Protected operation |
| --- | --- |
| `identity.users.invite` | `inviteUser()` |
| `identity.invitations.read` | `getInvitationStatus()` |
| `identity.invitations.resend` | `resendInvitation()` |

Other seeded roles currently have no permissions. Additional domain permissions will be introduced alongside their corresponding business operations. Permission mappings are managed through migrations for now.

The identity repository resolves permission codes alongside roles, deduplicating permissions inherited through multiple roles. `/me` exposes `permissions`, replacing the former `capabilities` placeholder. Pending users may have assigned permissions but cannot exercise them.

### Centralized authorization

`domain/authorization.policy.ts` evaluates permissions and role-assignment restrictions. `application/authorization.guard.ts` enforces permission decisions using `IdentityAccessDenied`, mapped to HTTP 403. All three protected invitation operations require an active requester and the corresponding permission. Inviting an administrator additionally requires the ADMIN role. This is a role-assignment restriction, not a permission bypass.

Authentication is enforced at the presentation boundary; permission enforcement remains in application services so non-HTTP callers do not bypass it. The trusted SYSTEM bootstrap invokes internal provisioning directly. Activation and self-identity resolution use account-state and ownership rules rather than explicit RBAC permissions.

Before delegating invitation permissions to non-admin roles, define a broader role-assignment policy to prevent escalation through other privileged roles. Frontend visibility controls are not a security boundary.


## Current role mapping

The seeded roles are ADMIN, LEADERSHIP, ATTENDANCE_MANAGER, CHECK_IN_OPERATOR, UNIT_COORDINATOR and FOLLOW_UP_OFFICER. Only ADMIN has the three initial permissions; other role mappings will be added as the corresponding modules are implemented. Database role codes are uppercase in the original migrations; the application currently returns lowercase role codes and account statuses. Keep enum and repository mappings consistent.

Authorization uses default deny and additive permissions. No direct user grants or ADMIN permission bypass. The live administrator's `/me` response confirmed all three permissions. Reported authorization regression suites passed; live non-admin denial and normal invitation tests remain pending.
