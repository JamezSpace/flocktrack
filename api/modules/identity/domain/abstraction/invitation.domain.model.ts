import type { UserStatusType } from "../enum/identity.enum.ts";
import type { Initiator } from "./initiator.domain.model.ts";
import type { InvitationStatusType } from "../enum/invitation.enum.ts";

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

interface InvitationSummary {
    id: string;
    userId: string;
    firstName: string;
    lastName: string;
    email: string;
    roles: string[];
    deliveryStatus: InvitationStatusType;
    accountStatus: UserStatusType;
}

export type { Invitation, NewInvitation, InvitationSummary };
