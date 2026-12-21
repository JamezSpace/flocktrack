import type { IdentityUser, NewIdentityUser } from "../domain/identity.domain.model.ts";

interface I_IdentityRepository {
    createPendingUser(user: NewIdentityUser, invitedBy: string): Promise<IdentityUser>;

    findById(id: string): Promise<IdentityUser | null>;

    findByFirebaseUid(
        firebaseUid: string
    ): Promise<IdentityUser | null>;
}

export type { I_IdentityRepository };
