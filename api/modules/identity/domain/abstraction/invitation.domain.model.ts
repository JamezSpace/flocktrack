import type { Initiator } from "./abstraction/initiator.domain.model.ts";
import type { InvitationStatusType } from "./invitation.enum.ts";

type Invitation = Initiator & {
    id: string;
    userId: string;
    status: InvitationStatusType;
    providerMessageId: string | null;
    attemptCount: number;
    lastError: string | null;
    sentAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
};

type NewInvitation = Initiator & {
    userId: string;
};

export type { Invitation, NewInvitation };
