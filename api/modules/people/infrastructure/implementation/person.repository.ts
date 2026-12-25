import type { PoolClient } from "pg";
import type { I_PersonRepository } from "../abstraction/person.repository.interface.ts";
import type {
    CurrentResidence,
    NewPerson,
    Person,
    PhoneNumber,
    StudentProfile
} from "../../domain/abstraction/person.domain.model.ts";
import { PersonPolicy } from "../../domain/person.policy.ts";

// PostgreSQL timestamps embedded in JSON arrive as strings.
type JsonRow<T> = {
    [K in keyof T]: T[K] extends Date ? string : T[K];
};

type PersonRow = Omit<Person, "phoneNumbers" | "studentProfile" | "currentResidence" | "profileVersion"> & {
    phoneNumbers: JsonRow<PhoneNumber>[];
    studentProfile: JsonRow<StudentProfile> | null;
    currentResidence: JsonRow<CurrentResidence> | null;
    profileVersion: string;
};

const PERSON_SELECT = `
    SELECT
        p.id,
        p.first_name AS "firstName",
        p.middle_name AS "middleName",
        p.last_name AS "lastName",
        p.gender,
        p.email,
        to_char(p.date_of_birth, 'YYYY-MM-DD')
            AS "dateOfBirth",
        p.registered_by AS "registeredBy",
        p.profile_version::text AS "profileVersion",
        p.created_at AS "createdAt",
        p.updated_at AS "updatedAt",

        COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'id', pn.id,
                        'phoneNumber', pn.phone_number,
                        'isPrimary', pn.is_primary,
                        'createdAt', pn.created_at
                    )
                    ORDER BY
                        pn.is_primary DESC,
                        pn.created_at,
                        pn.id
                )
                FROM people.phone_numbers pn
                WHERE pn.person_id = p.id
            ),
            '[]'::jsonb
        ) AS "phoneNumbers",

        CASE
            WHEN sp.person_id IS NULL THEN NULL
            ELSE jsonb_build_object(
                'departmentId', sp.department_id,
                'currentLevel', sp.current_level,
                'matriculationYear', sp.matriculation_year,
                'academicStatus', sp.academic_status,
                'graduatedAt',
                    to_char(sp.graduated_at, 'YYYY-MM-DD'),
                'createdAt', sp.created_at,
                'updatedAt', sp.updated_at
            )
        END AS "studentProfile",

        CASE
            WHEN r.id IS NULL THEN NULL
            ELSE jsonb_build_object(
                'id', r.id,
                'residenceType', r.residence_type,
                'hallId', r.hall_id,
                'address', r.address,
                'startedAt', r.started_at,
                'endedAt', r.ended_at,
                'createdAt', r.created_at
            )
        END AS "currentResidence"

    FROM people.persons p

    LEFT JOIN people.student_profiles sp
        ON sp.person_id = p.id

    LEFT JOIN people.residences r
        ON r.person_id = p.id
        AND r.ended_at IS NULL
`;

class PersonRepository implements I_PersonRepository {
    constructor(private readonly db: PoolClient) {}

    async create(person: NewPerson, registeredBy: string): Promise<Person> {
        PersonPolicy.assertPhoneNumbers(person.phoneNumbers);
        const { studentProfile, residence } = person;

        // All child inserts use the same generated ID and succeed or fail together.
        const { rows } = await this.db.query<{ id: string }>(`
            WITH registered AS (
                INSERT INTO people.persons (
                    first_name, middle_name, last_name, gender, email, date_of_birth, registered_by
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                RETURNING id
            ), phones AS (
                INSERT INTO people.phone_numbers (person_id, phone_number, is_primary)
                SELECT p.id, n."phoneNumber", n."isPrimary"
                FROM registered p
                CROSS JOIN jsonb_to_recordset($8::jsonb) AS n("phoneNumber" text, "isPrimary" boolean)
            ), profile AS (
                INSERT INTO people.student_profiles (
                    person_id, department_id, current_level, matriculation_year
                )
                SELECT id, $9::uuid, $10, $11
                FROM registered
                WHERE $9::uuid IS NOT NULL
            )
            INSERT INTO people.residences (person_id, residence_type, hall_id, address)
            SELECT id, $12, $13, $14 FROM registered
            RETURNING person_id AS id
        `, [
            person.firstName, person.middleName, person.lastName, person.gender,
            person.email, person.dateOfBirth, registeredBy,
            JSON.stringify(person.phoneNumbers),
            studentProfile?.departmentId ?? null,
            studentProfile?.currentLevel ?? null,
            studentProfile?.matriculationYear ?? null,
            residence.residenceType, residence.hallId, residence.address
        ]);

        if (!rows[0]) throw new Error("Person creation returned no ID.");

        const saved = await this.findById(rows[0].id);
        if (!saved) throw new Error("Could not retrieve the registered person.");

        return saved;
    }

    findById(personId: string): Promise<Person | null> {
        return this.findOne("id", personId);
    }

    findByPhoneNumber(normalizedPhoneNumber: string): Promise<Person | null> {
        return this.findOne("phoneNumber", normalizedPhoneNumber);
    }

    private async findOne(by: "id" | "phoneNumber", value: string): Promise<Person | null> {
        const predicate = by === "id"
            ? "p.id = $1"
            : "p.id = (SELECT person_id FROM people.phone_numbers WHERE phone_number = $1)";

        const { rows } = await this.db.query<PersonRow>(`
            ${PERSON_SELECT}
            WHERE ${predicate}
        `, [value]);

        return rows[0] ? this.toDomain(rows[0]) : null;
    }

    private toDomain(row: PersonRow): Person {
        const { phoneNumbers, studentProfile, currentResidence, profileVersion, ...person } = row;

        if (phoneNumbers.filter(phone => phone.isPrimary).length !== 1)
            throw new Error("Persisted person must have exactly one primary phone number.");

        if (!currentResidence)
            throw new Error("Persisted person has no current residence.");

        return {
            ...person,
            profileVersion: BigInt(profileVersion),
            phoneNumbers: phoneNumbers.map(phone => ({
                ...phone,
                createdAt: new Date(phone.createdAt)
            })),
            studentProfile: studentProfile ? {
                ...studentProfile,
                createdAt: new Date(studentProfile.createdAt),
                updatedAt: new Date(studentProfile.updatedAt)
            } : null,
            currentResidence: {
                ...currentResidence,
                startedAt: new Date(currentResidence.startedAt),
                createdAt: new Date(currentResidence.createdAt)
            }
        };
    }
}

export default PersonRepository;
