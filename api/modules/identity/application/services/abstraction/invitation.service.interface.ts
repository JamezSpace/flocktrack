import type { Invitation } from "../../../domain/abstraction/invitation.domain.model.ts";


interface I_InvitationService {
    sendInvitation(invitationId: string): Promise<Invitation>;

    resendInvitation(
        userId: string,
        initiatedBy: string
    ): Promise<Invitation>;
}

export type { I_InvitationService };