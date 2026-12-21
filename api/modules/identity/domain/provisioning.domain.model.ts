import type { RoleCodeType } from "./identity.enum.ts";
import type { ProvisioningStatusType } from "./provisioning.enum.ts";

interface ProvisioningPayload {
    firstName: string;
    lastName: string;
    roles: RoleCodeType[];
}

interface ProvisioningOperation {
    id: string;
    firebaseUid: string;
    email: string;
    payload: ProvisioningPayload;
    initiatedBy: string;

    status: ProvisioningStatusType;
    attemptCount: number;
    lastError: string | null;
    nextRetryAt: Date | null;

    lockedBy: string | null;
    lockedUntil: Date | null;

    createdAt: Date;
    updatedAt: Date;
    completedAt: Date | null;
}

interface CreateProvisioningInput {
    firebaseUid: string;
    email: string;
    payload: ProvisioningPayload;
    initiatedBy: string;
}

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
