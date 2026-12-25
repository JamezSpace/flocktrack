const UserStatus = {
    PENDING: "pending",
    ACTIVE: "active",
    SUSPENDED: "suspended",
    DEACTIVATED: "deactivated"
} as const;

const RoleCode = {
    ADMIN: "admin",
    LEADERSHIP: "leadership",
    ATTENDANCE_MANAGER: "attendance_manager",
    CHECK_IN_OPERATOR: "check_in_operator",
    UNIT_COORDINATOR: "unit_coordinator",
    FOLLOW_UP_OFFICER: "follow_up_officer",
    PROFILE_REVIEWER: "profile_reviewer"
} as const;

type UserStatusType = typeof UserStatus[keyof typeof UserStatus];
type RoleCodeType = typeof RoleCode[keyof typeof RoleCode];

export { UserStatus, RoleCode };
export type { UserStatusType, RoleCodeType };