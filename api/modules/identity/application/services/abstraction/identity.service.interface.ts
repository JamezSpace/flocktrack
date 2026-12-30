import type { InvitationSummary } from "../../../domain/abstraction/invitation.domain.model.ts";
import type { InvitationResult, InvitationStatus } from "./provisioning.service.interface.ts";
import type { InviteUserInput } from "../../model/identity.service.model.ts";
import type { IdentityUser } from "../../../domain/abstraction/identity.domain.model.ts";
import type { Invitation } from "../../../domain/abstraction/invitation.domain.model.ts";

interface I_IdentityService extends Pick<I_AccountProvisioningService<InviteUserInput>,
    "inviteUser" | "resendInvitation" | "activateUser"> {
    listInvitations(firebaseUid: string): Promise<InvitationSummary[]>;

    getInvitationStatus(operationId: string, firebaseUid: string): Promise<InvitationStatus>;

    resolveIdentity(firebaseUid: string): Promise<IdentityUser>;
}

interface I_AccountProvisioningService<InviteUserInput> {
    inviteUser(input: InviteUserInput, invitedBy: string): Promise<InvitationResult>;

    resendInvitation(userId: string, requestedBy: string): Promise<Invitation>;

    activateUser(firebaseUid: string, verifiedEmail: string): Promise<IdentityUser>;

    revokeInvitation(userId: string, revokedBy: string): Promise<void>;
}

export type { I_IdentityService, I_AccountProvisioningService }
