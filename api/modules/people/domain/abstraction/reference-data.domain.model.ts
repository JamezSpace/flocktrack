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

export type { Faculty, Department, Hall };
