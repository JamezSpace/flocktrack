const Gender = {
    MALE: "MALE",
    FEMALE: "FEMALE"
} as const;

const AcademicStatus = {
    ACTIVE: "ACTIVE",
    DEFERRED: "DEFERRED",
    GRADUATED: "GRADUATED",
    WITHDRAWN: "WITHDRAWN"
} as const;

const ResidenceType = {
    PUBLIC_HALL: "PUBLIC_HALL",
    PRIVATE_HALL: "PRIVATE_HALL",
    OFF_CAMPUS: "OFF_CAMPUS"
} as const;

const ProfileChangeStatus = {
    PENDING: "PENDING",
    APPROVED: "APPROVED",
    REJECTED: "REJECTED",
    STALE: "STALE"
} as const;

type GenderType = typeof Gender[keyof typeof Gender];

type AcademicStatusType =
    typeof AcademicStatus[keyof typeof AcademicStatus];

type ResidenceTypeValue =
    typeof ResidenceType[keyof typeof ResidenceType];

type ProfileChangeStatusType =
    typeof ProfileChangeStatus[keyof typeof ProfileChangeStatus];

export {
    Gender,
    AcademicStatus,
    ResidenceType,
    ProfileChangeStatus
};

export type {
    GenderType,
    AcademicStatusType,
    ResidenceTypeValue,
    ProfileChangeStatusType
};