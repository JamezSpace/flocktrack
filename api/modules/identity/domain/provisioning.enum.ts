const ProvisioningStatus = {
    PENDING: "pending",
    PROCESSING: "processing",
    RECOVERY_REQUIRED: "recovery_required",
    COMPENSATED: "compensated",
    COMPLETED: "completed",
    FAILED: "failed"
} as const;

type ProvisioningStatusType = typeof ProvisioningStatus[keyof typeof ProvisioningStatus];

export { ProvisioningStatus };
export type { ProvisioningStatusType };
