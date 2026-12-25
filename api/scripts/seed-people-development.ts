import type { PoolClient } from "pg";
import type { Hall } from "../modules/people/domain/abstraction/reference-data.domain.model.ts";
import { ResidenceType } from "../modules/people/domain/enum/people.enum.ts";
import { createDatabasePool } from "./postgres-client.ts";
import { createTransactionManager } from "./transaction-manager.ts";

async function seedReferenceData(client: PoolClient) {
    const { rows: departments } = await client.query<{ facultyId: string; departmentId: string }>(`
        WITH faculty AS (
            INSERT INTO people.faculties (name)
            VALUES ('[DEV] Faculty')
            ON CONFLICT (lower(name)) DO UPDATE SET is_active = true
            RETURNING id
        )
        INSERT INTO people.departments (faculty_id, name, programme_duration_years)
        SELECT id, '[DEV] Department', 4 FROM faculty
        ON CONFLICT (faculty_id, lower(name)) DO UPDATE
            SET is_active = true,
                programme_duration_years = EXCLUDED.programme_duration_years
        RETURNING faculty_id AS "facultyId", id AS "departmentId"
    `);

    const department = departments[0];
    if (!department) throw new Error("Could not seed the development faculty and department.");

    const { rows: halls } = await client.query<Pick<Hall, "id" | "name" | "residenceType">>(`
        INSERT INTO people.halls AS h (name, residence_type)
        VALUES ('[DEV] Public Hall', $1), ('[DEV] Private Hall', $2)
        ON CONFLICT (lower(name)) DO UPDATE SET is_active = true
        WHERE h.residence_type = EXCLUDED.residence_type
        RETURNING id, name, residence_type AS "residenceType"
    `, [ResidenceType.PUBLIC_HALL, ResidenceType.PRIVATE_HALL]);

    if (halls.length !== 2)
        throw new Error("Check the residence types of the existing [DEV] halls. Seeding rolled back.");

    return { ...department, halls };
}

async function seedPeopleDevelopment() {
    if (process.env.NODE_ENV !== "development" ||
        process.env.ALLOW_DEVELOPMENT_SEED !== "true" ||
        !process.env.DB_CONN_STRING?.trim()) {
        throw new Error("Development seeding requires NODE_ENV=development, ALLOW_DEVELOPMENT_SEED=true and DB_CONN_STRING.");
    }

    const pool = createDatabasePool();
    try {
        const transactions = createTransactionManager(pool);
        const result = await transactions.withTransaction(seedReferenceData);
        console.log(JSON.stringify(result, null, 2));
    } finally {
        await pool.end();
    }
}

if (import.meta.main) {
    try {
        await seedPeopleDevelopment();
    } catch (error) {
        console.error("People seed failed.", error instanceof Error ? error.message : "Unexpected error.");
        process.exitCode = 1;
    }
}

export { seedPeopleDevelopment };
