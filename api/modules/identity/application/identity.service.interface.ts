import type { InvitationResult, InvitationStatus } from "./provisioning.service.interface.ts";
import type { InviteUserInput } from "./model/identity.service.model.ts";
import type { IdentityUser } from "../domain/identity.domain.model.ts";

interface I_IdentityService extends Pick<I_AccountProvisioningService<InviteUserInput>, "inviteUser"> {
    getInvitationStatus(operationId: string, firebaseUid: string): Promise<InvitationStatus>;

    resolveIdentity(firebaseUid: string): Promise<IdentityUser>;
}

interface I_AccountProvisioningService<InviteUserInput> {
    inviteUser(input: InviteUserInput, invitedBy: string): Promise<InvitationResult>;

    resendInvitation(userId: string, requestedBy: string): Promise<void>;

    activateUser(firebaseUid: string): Promise<IdentityUser>;

    revokeInvitation(userId: string, revokedBy: string): Promise<void>;
}

export type { I_IdentityService, I_AccountProvisioningService }
