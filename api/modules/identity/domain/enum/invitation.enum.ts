const InvitationStatus = {
    PENDING: "PENDING",
    SENT: "SENT",
    FAILED: "FAILED"
} as const;

type InvitationStatusType = typeof InvitationStatus[keyof typeof InvitationStatus];

export { InvitationStatus };
export type { InvitationStatusType };
