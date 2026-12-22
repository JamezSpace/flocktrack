import type { Invitation, NewInvitation } from "../../domain/abstraction/invitation.domain.model.ts";


interface I_InvitationRepository {
    // each manual resend creates a new pending invitation to preserve delivery history.
    create(invitation: NewInvitation): Promise<Invitation>;

    findById(id: string): Promise<Invitation | null>;

    findByUserId(userId: string): Promise<Invitation[]>;

    // atomically start the only delivery attempt for a pending invitation.
    beginAttempt(id: string): Promise<boolean>;

    markSent(id: string, providerMessageId: string): Promise<boolean>;

    markFailed(id: string, error: string): Promise<boolean>;
}

export type { I_InvitationRepository };
