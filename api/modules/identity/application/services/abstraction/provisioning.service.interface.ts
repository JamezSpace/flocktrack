import type { IdentityUser } from "../../../domain/abstraction/identity.domain.model.ts";
import type { Initiator } from "../../../domain/abstraction/initiator.domain.model.ts";
import type { ProvisioningOperation } from "../../../domain/abstraction/provisioning.domain.model.ts";
import type { InviteUserInput } from "../../model/identity.service.model.ts";

type InvitationResult = IdentityUser | { operationId: string };

interface ProvisionedIdentity {
    user: IdentityUser;
    invitationId: string | null;
}

type InvitationStatus = Pick<ProvisioningOperation, "status" | "createdAt" | "updatedAt" | "completedAt"> & {
    operationId: string;
};

interface I_ProvisioningService {
    getInvitationStatus(operationId: string): Promise<InvitationStatus>;

    provisionUser(input: InviteUserInput, initiator: Initiator): Promise<ProvisionedIdentity | { operationId: string }>;

    // returns null when there is no eligible operation.
    recoverNext(): Promise<IdentityUser | null>;
}

export type { I_ProvisioningService, ProvisionedIdentity, InvitationResult, InvitationStatus };
