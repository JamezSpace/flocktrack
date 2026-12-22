import type { RoleCodeType } from "../enum/identity.enum.ts";
import type { ProvisioningStatusType } from "../enum/provisioning.enum.ts";
import type { Initiator } from "./initiator.domain.model.ts";


interface ProvisioningPayload {
    firstName: string;
    lastName: string;
    roles: RoleCodeType[];
}

type ProvisioningOperation = Initiator & {
    id: string;
    firebaseUid: string;
    email: string;
    payload: ProvisioningPayload;

    status: ProvisioningStatusType;
    attemptCount: number;
    lastError: string | null;
    nextRetryAt: Date | null;

    lockedBy: string | null;
    lockedUntil: Date | null;

    createdAt: Date;
    updatedAt: Date;
    completedAt: Date | null;
};

type CreateProvisioningInput = Initiator & {
    firebaseUid: string;
    email: string;
    payload: ProvisioningPayload;
};

interface ProvisioningLease {
    operationId: string;
    lockedBy: string;
    attemptCount: number;
}

export type {
    ProvisioningPayload,
    ProvisioningOperation,
    CreateProvisioningInput,
    ProvisioningLease
};
