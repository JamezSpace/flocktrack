import { requirePermission } from "../../identity/application/authorization.guard.ts";
import { IdentityNotFound } from "../../identity/application/errors/identity.errors.ts";
import type { PermissionCodeType } from "../../identity/domain/enum/permission.enum.ts";
import type { I_IdentityRepository } from "../../identity/infrastructure/abstraction/identity.repository.interface.ts";

class AttendanceAuthorization {
    constructor(private readonly identities: Pick<I_IdentityRepository, "findByFirebaseUid">) {}

    async identity(uid: string) {
        const user = await this.identities.findByFirebaseUid(uid);
        if (!user) throw new IdentityNotFound();
        return user;
    }

    async require(uid: string, permission: PermissionCodeType) {
        const user = await this.identity(uid);
        requirePermission(user, permission);
        return user.id;
    }
}

export default AttendanceAuthorization;
