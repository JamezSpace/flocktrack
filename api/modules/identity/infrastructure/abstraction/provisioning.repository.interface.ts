import type { 
    CreateProvisioningInput, ProvisioningOperation, ProvisioningLease
} from "../../domain/abstraction/provisioning.domain.model.ts";

interface I_ProvisioningRepository {
    create(input: CreateProvisioningInput): Promise<ProvisioningOperation>;

    findById(id: string): Promise<ProvisioningOperation | null>;

    findUnresolvedByEmail(email: string): Promise<ProvisioningOperation | null>;

    // each successful claim atomically increments attemptCount to invalidate older leases.
    claim(
        id: string,
        executorId: string,
        leaseDurationMs: number
    ): Promise<ProvisioningOperation | null>;

    claimNext(
        executorId: string,
        leaseDurationMs: number
    ): Promise<ProvisioningOperation | null>;

    // renewals and transitions return false for stale or expired leases. Database errors throw.
    renewLease(lease: ProvisioningLease, leaseDurationMs: number): Promise<boolean>;

    // transitions clear the lease. A rejected completion must roll back identity creation.
    markCompleted(lease: ProvisioningLease): Promise<boolean>;

    markRecoveryRequired(
        lease: ProvisioningLease,
        error: string,
        nextRetryAt: Date
    ): Promise<boolean>;

    markCompensated(lease: ProvisioningLease): Promise<boolean>;

    markFailed(lease: ProvisioningLease, error: string): Promise<boolean>;
}

export type { I_ProvisioningRepository };
