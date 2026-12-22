import type { IdentityUser } from "../domain/abstraction/identity.domain.model.ts";
import { AuthorizationPolicy } from "../domain/authorization.policy.ts";
import type { PermissionCodeType } from "../domain/enum/permission.enum.ts";
import { IdentityAccessDenied } from "./errors/identity.errors.ts";

function requirePermission(user: IdentityUser, permission: PermissionCodeType): void {
    if (!AuthorizationPolicy.hasPermission(user, permission))
        throw new IdentityAccessDenied("You do not have permission to perform this action.");
}

export { requirePermission };
