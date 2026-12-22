import type { NewIdentityUser, IdentityUser } from "../../domain/abstraction/identity.domain.model.ts";


interface I_IdentityRepository {
    createPendingUser(user: NewIdentityUser, invitedBy: string | null): Promise<IdentityUser>;

    activatePendingUser(firebaseUid: string, email: string): Promise<boolean>;

    findById(id: string): Promise<IdentityUser | null>;

    findByFirebaseUid(
        firebaseUid: string
    ): Promise<IdentityUser | null>;
}

export type { I_IdentityRepository };
