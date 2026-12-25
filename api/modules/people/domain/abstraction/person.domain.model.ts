import type { AcademicStatusType, GenderType, ResidenceType } from "../enum/people.enum.ts";

// phone number
interface PhoneNumber {
    readonly id: string;
    readonly phoneNumber: string;
    readonly isPrimary: boolean;
    readonly createdAt: Date;
}

// student profile
interface StudentProfile {
    readonly departmentId: string;
    readonly currentLevel: number;
    readonly matriculationYear: number | null;
    readonly academicStatus: AcademicStatusType;
    readonly graduatedAt: string | null;
    readonly createdAt: Date;
    readonly updatedAt: Date;
}

// hall residence details
interface HallResidenceDetails {
    readonly residenceType:
        | typeof ResidenceType.PUBLIC_HALL
        | typeof ResidenceType.PRIVATE_HALL;

    readonly hallId: string;
    readonly address: string | null;
}

// off campus residence details
interface OffCampusResidenceDetails {
    readonly residenceType: typeof ResidenceType.OFF_CAMPUS;
    readonly hallId: null;
    readonly address: string;
}

// residence details
type ResidenceDetails =
    | HallResidenceDetails
    | OffCampusResidenceDetails;

// residence
type Residence = ResidenceDetails & {
    readonly id: string;
    readonly startedAt: Date;
    readonly endedAt: Date | null;
    readonly createdAt: Date;
};

// current residence
type CurrentResidence = Residence & {
    readonly endedAt: null;
};

// person
interface Person {
    readonly id: string;

    readonly firstName: string;
    readonly middleName: string | null;
    readonly lastName: string;

    readonly gender: GenderType;
    readonly email: string | null;
    readonly dateOfBirth: string | null;

    readonly phoneNumbers: readonly PhoneNumber[];
    readonly studentProfile: StudentProfile | null;
    readonly currentResidence: CurrentResidence;

    readonly profileVersion: bigint;

    readonly registeredBy: string;

    readonly createdAt: Date;
    readonly updatedAt: Date;
}

type NewPhoneNumber = Pick<PhoneNumber, "phoneNumber" | "isPrimary">;

type NewStudentProfile = Pick<
    StudentProfile,
    "departmentId" | "currentLevel" | "matriculationYear"
>;

interface NewPerson {
    readonly firstName: string;
    readonly middleName: string | null;
    readonly lastName: string;

    readonly gender: GenderType;
    readonly email: string | null;
    readonly dateOfBirth: string | null;

    readonly phoneNumbers: readonly NewPhoneNumber[];
    readonly studentProfile: NewStudentProfile | null;
    readonly residence: ResidenceDetails;
}

export type {
    NewPerson,
    NewPhoneNumber,
    NewStudentProfile,
    Person,
    PhoneNumber,
    StudentProfile,
    Residence,
    ResidenceDetails,
    CurrentResidence
};