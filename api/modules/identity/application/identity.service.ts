import type { IdentityUser } from "../domain/identity.domain.model.ts";
import type { I_ProvisioningService } from "./provisioning.service.interface.ts";
import { RoleCode, UserStatus } from "../domain/identity.enum.ts";
import type { InviteUserInput } from "./model/identity.service.model.ts";
import type { I_IdentityService } from "./identity.service.interface.ts";
import type { I_IdentityRepository } from "../infrastructure/identity.repository.interface.ts";

import {
    IdentityAccessDenied,
    IdentityNotFound,
    InvalidInvitation,
    translateIdentityError
} from "./errors/identity.errors.ts";

class IdentityService implements I_IdentityService {
    private readonly repository: I_IdentityRepository;
    private readonly provisioning: I_ProvisioningService;

    constructor(repository: I_IdentityRepository, provisioning: I_ProvisioningService) {
        this.repository = repository;
        this.provisioning = provisioning;
    }

    private requireAdmin(user: IdentityUser | null) {
        if (user?.status !== UserStatus.ACTIVE ||
            !user.roles.some(role => role.code === RoleCode.ADMIN)) {
            throw new IdentityAccessDenied("An active administrator is required.");
        }
    }

    async getInvitationStatus(operationId: string, firebaseUid: string) {
        const requester = await this.repository.findByFirebaseUid(firebaseUid).catch(translateIdentityError);
        this.requireAdmin(requester);

        return this.provisioning.getInvitationStatus(operationId);
    }

    async inviteUser(input: InviteUserInput, invitedBy: string) {
        const inviter = await this.repository.findById(invitedBy).catch(translateIdentityError);
        this.requireAdmin(inviter);

        const email = input.email.trim().toLowerCase();
        const firstName = input.firstName.trim();
        const lastName = input.lastName.trim();
        
        if (firstName.length < 2 || lastName.length < 2) {
            throw new InvalidInvitation("Names must contain at least two characters after trimming.");
        }

        return this.provisioning.provisionUser({
            email, firstName, lastName, roles: input.roles
        }, invitedBy);
    }

    async resolveIdentity(firebaseUid: string) {
        const user = await this.repository.findByFirebaseUid(firebaseUid).catch(translateIdentityError);

        if (!user) throw new IdentityNotFound();

        if (user.status !== UserStatus.ACTIVE) {
            throw new IdentityAccessDenied("An active account is required.");
        }

        return user;
    }
}

export default IdentityService;
