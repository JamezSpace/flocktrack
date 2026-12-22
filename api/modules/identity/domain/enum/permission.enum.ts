const PermissionCode = {
    INVITE_USERS: "identity.users.invite",
    READ_INVITATIONS: "identity.invitations.read",
    RESEND_INVITATIONS: "identity.invitations.resend"
} as const;

type PermissionCodeType = typeof PermissionCode[keyof typeof PermissionCode];

export { PermissionCode };
export type { PermissionCodeType };
