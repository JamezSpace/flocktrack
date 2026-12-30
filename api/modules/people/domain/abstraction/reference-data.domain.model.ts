import type { ResidenceType } from "../enum/people.enum.ts";

interface Faculty {
    readonly id: string;
    readonly name: string;
    readonly isActive: boolean;
    readonly createdAt: Date;
}

interface Department {
    readonly id: string;
    readonly facultyId: string;
    readonly name: string;
    readonly programmeDurationYears: number;
    readonly isActive: boolean;
    readonly createdAt: Date;
}

interface Hall {
    readonly id: string;
    readonly name: string;
    readonly residenceType:
        | typeof ResidenceType.PUBLIC_HALL
        | typeof ResidenceType.PRIVATE_HALL;
    readonly isActive: boolean;
    readonly createdAt: Date;
}

interface ReferenceData {
    faculties: Faculty[];
    departments: Department[];
    halls: Hall[];
}

type ReferenceRecord =
    | { kind: "faculties"; name: string }
    | ({ kind: "departments" } & Pick<Department, "name" | "facultyId" | "programmeDurationYears">)
    | ({ kind: "halls" } & Pick<Hall, "name" | "residenceType">);

export type { Faculty, Department, Hall, ReferenceData, ReferenceRecord };
