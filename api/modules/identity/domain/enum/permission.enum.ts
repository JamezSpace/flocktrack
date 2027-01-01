const PermissionCode = {
    // Identity
    INVITE_USERS: "identity.users.invite",
    READ_INVITATIONS: "identity.invitations.read",
    RESEND_INVITATIONS: "identity.invitations.resend",

    // Attendance
    READ_SERVICE_TYPES: "attendance.service_types.read",
    CREATE_SERVICE_TYPES: "attendance.service_types.create",
    UPDATE_SERVICE_TYPES: "attendance.service_types.update",
    DISCONTINUE_SERVICE_TYPES: "attendance.service_types.discontinue",
    READ_SCHEDULES: "attendance.schedules.read",
    CREATE_SCHEDULES: "attendance.schedules.create",
    REVISE_SCHEDULES: "attendance.schedules.revise",
    DISCONTINUE_SCHEDULES: "attendance.schedules.discontinue",
    READ_OCCURRENCES: "attendance.occurrences.read",
    CREATE_OCCURRENCES: "attendance.occurrences.create",
    RESCHEDULE_OCCURRENCES: "attendance.occurrences.reschedule",
    CANCEL_OCCURRENCES: "attendance.occurrences.cancel",
    OPEN_CHECK_INS: "attendance.check_ins.open",
    CLOSE_CHECK_INS: "attendance.check_ins.close",
    DELEGATE_CHECK_INS: "attendance.check_ins.delegate",
    REQUEST_OWN_REVERSALS: "attendance.reversals.request_own",
    REVERSE_CHECK_INS: "attendance.reversals.direct",
    READ_REVERSALS: "attendance.reversals.read",
    REVIEW_REVERSALS: "attendance.reversals.review",
    RECORD_LATE_CHECK_INS: "attendance.check_ins.record_late",
    RECORD_CHECK_INS: "attendance.check_ins.record",
    READ_CHECK_INS: "attendance.check_ins.read",
    RECONCILE_CHECK_INS: "attendance.check_ins.reconcile",

    // People — persons
    REGISTER_PERSONS: "people.persons.register",
    SEARCH_PERSONS: "people.persons.search",
    READ_PERSONS: "people.persons.read",
    UPDATE_PERSONS: "people.persons.update",

    // People — profile changes
    CREATE_PROFILE_CHANGE_REQUESTS: "people.profile_change_requests.create",
    READ_PROFILE_CHANGE_REQUESTS: "people.profile_change_requests.read",
    REVIEW_PROFILE_CHANGE_REQUESTS: "people.profile_change_requests.review",
    READ_PROFILE_CHANGE_EVENTS: "people.profile_change_events.read",

    // People — reference data
    READ_PEOPLE_REFERENCE_DATA: "people.reference_data.read",
    MANAGE_PEOPLE_REFERENCE_DATA: "people.reference_data.manage"
} as const;

type PermissionCodeType =
    typeof PermissionCode[keyof typeof PermissionCode];

export { PermissionCode };
export type { PermissionCodeType };