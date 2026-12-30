import type { InvitationSummary } from "../../domain/abstraction/invitation.domain.model.ts";
import type { NewIdentityUser, IdentityUser } from "../../domain/abstraction/identity.domain.model.ts";


interface I_IdentityRepository {
    createPendingUser(user: NewIdentityUser, invitedBy: string | null): Promise<IdentityUser>;

    activatePendingUser(firebaseUid: string, email: string): Promise<boolean>;

    listInvitations(): Promise<InvitationSummary[]>;

    findById(id: string): Promise<IdentityUser | null>;

    findByFirebaseUid(
        firebaseUid: string
    ): Promise<IdentityUser | null>;
}

export type { I_IdentityRepository };
