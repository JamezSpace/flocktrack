import type { ProvisioningOperation } from "../domain/provisioning.domain.model.ts";
import type { IdentityUser } from "../domain/identity.domain.model.ts";
import type { InviteUserInput } from "./model/identity.service.model.ts";

type InvitationResult = IdentityUser | { operationId: string };

type InvitationStatus = Pick<ProvisioningOperation, "status" | "createdAt" | "updatedAt" | "completedAt"> & {
    operationId: string;
};

interface I_ProvisioningService {
    getInvitationStatus(operationId: string): Promise<InvitationStatus>;

    provisionUser(input: InviteUserInput, initiatedBy: string): Promise<InvitationResult>;

    // returns null when there is no eligible operation.
    recoverNext(): Promise<IdentityUser | null>;
}

export type { I_ProvisioningService, InvitationResult, InvitationStatus };
