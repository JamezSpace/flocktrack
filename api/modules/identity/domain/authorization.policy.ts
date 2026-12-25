import type { IdentityUser } from "./abstraction/identity.domain.model.ts";
import { RoleCode, UserStatus, type RoleCodeType } from "./enum/identity.enum.ts";
import type { PermissionCodeType } from "./enum/permission.enum.ts";

class AuthorizationPolicy {
    static hasPermission(user: IdentityUser, permission: PermissionCodeType): boolean {
        return user.status === UserStatus.ACTIVE && user.permissions.includes(permission);
    }

    static canAssignInvitationRoles(user: IdentityUser, roles: readonly RoleCodeType[]): boolean {
        return !roles.includes(RoleCode.ADMIN) || user.roles.some(role => role.code === RoleCode.ADMIN);
    }
}

export { AuthorizationPolicy };
