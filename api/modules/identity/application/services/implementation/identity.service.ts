import { InitiatorType } from "../../../domain/abstraction/initiator.domain.model.ts";
import { AuthorizationPolicy } from "../../../domain/authorization.policy.ts";
import { PermissionCode } from "../../../domain/enum/permission.enum.ts";
import { requirePermission } from "../../authorization.guard.ts";
import type { I_InvitationService } from "../abstraction/invitation.service.interface.ts";
import type { I_ProvisioningService } from "../abstraction/provisioning.service.interface.ts";
import { RoleCode, UserStatus } from "../../../domain/enum/identity.enum.ts";
import type { InviteUserInput } from "../../model/identity.service.model.ts";
import type { I_IdentityService } from "../abstraction/identity.service.interface.ts";
import type { I_IdentityRepository } from "../../../infrastructure/abstraction/identity.repository.interface.ts";
import {
    IdentityAccessDenied,
    IdentityPending,
    IdentityNotFound,
    InvalidInvitation,
    translateIdentityError
} from "../../errors/identity.errors.ts";

class IdentityService implements I_IdentityService {
    constructor(
        private readonly repository: I_IdentityRepository,
        private readonly provisioning: I_ProvisioningService,
        private readonly invitations: I_InvitationService,
        private readonly reportDeliveryError: (invitationId: string) => void
    ) {}

    async listInvitations(firebaseUid: string) {
        const requester = await this.resolveIdentity(firebaseUid);
        requirePermission(requester, PermissionCode.READ_INVITATIONS);

        return this.repository.listInvitations().catch(translateIdentityError);
    }

    async getInvitationStatus(operationId: string, firebaseUid: string) {
        const requester = await this.repository.findByFirebaseUid(firebaseUid).catch(translateIdentityError);
        if (!requester) throw new IdentityNotFound();
        requirePermission(requester, PermissionCode.READ_INVITATIONS);

        return this.provisioning.getInvitationStatus(operationId);
    }

    async inviteUser(input: InviteUserInput, invitedBy: string) {
        const inviter = await this.repository.findById(invitedBy).catch(translateIdentityError);
        if (!inviter) throw new IdentityNotFound();
        requirePermission(inviter, PermissionCode.INVITE_USERS);

        const email = input.email.trim().toLowerCase();
        const firstName = input.firstName.trim();
        const lastName = input.lastName.trim();

        if (firstName.length < 2 || lastName.length < 2) {
            throw new InvalidInvitation("Names must contain at least two characters after trimming.");
        }

        const { roles } = input;
        if (!Array.isArray(roles) || !roles.length || new Set(roles).size !== roles.length ||
            roles.some(code => !Object.values(RoleCode).includes(code))) {
            throw new InvalidInvitation("Provide at least one valid role with no duplicates.");
        }

        if (!AuthorizationPolicy.canAssignInvitationRoles(inviter, roles))
            throw new IdentityAccessDenied("Only administrators can invite another administrator.");

        const result = await this.provisioning.provisionUser({
            email, firstName, lastName, roles
        }, { initiatorType: InitiatorType.USER, initiatedBy: invitedBy });

        if ("operationId" in result) return result;

        // Provisioning has committed. Delivery failures must not trigger another provisioning attempt.
        if (result.invitationId) {
            try {
                await this.invitations.sendInvitation(result.invitationId);
            } catch {
                this.reportDeliveryError(result.invitationId);
            }
        }

        return result.user;
    }

    resendInvitation(userId: string, requestedBy: string) {
        return this.invitations.resendInvitation(userId, requestedBy);
    }

    async activateUser(firebaseUid: string, verifiedEmail: string) {
        // a repeated request leaves the original activation timestamp intact.
        await this.repository.activatePendingUser(firebaseUid, verifiedEmail).catch(translateIdentityError);
        
        const user = await this.resolveIdentity(firebaseUid);
        if (user.email.toLowerCase() !== verifiedEmail.toLowerCase())
            throw new IdentityAccessDenied("The verified email does not match this account.");

        return user;
    }

    async resolveIdentity(firebaseUid: string) {
        const user = await this.repository.findByFirebaseUid(firebaseUid).catch(translateIdentityError);

        if (!user) throw new IdentityNotFound();

        if (user.status === UserStatus.PENDING)
            throw new IdentityPending("Account activation is required.");

        if (user.status !== UserStatus.ACTIVE) {
            throw new IdentityAccessDenied("An active account is required.");
        }

        return user;
    }
}

export default IdentityService;
