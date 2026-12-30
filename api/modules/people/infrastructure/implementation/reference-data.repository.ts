import type { PoolClient } from "pg";
import type { I_PeopleReferenceRepository } from "../abstraction/reference-data.repository.interface.ts";
import type { Department, Hall, Faculty, ReferenceRecord } from "../../domain/abstraction/reference-data.domain.model.ts";

class PeopleReferenceRepository implements I_PeopleReferenceRepository {
    // Use the registration transaction's client so shared locks last through person creation.
    constructor(private readonly db: PoolClient) {}

    async list() {
        const faculties = await this.db.query<Faculty>(`
            SELECT id, name, is_active AS "isActive", created_at AS "createdAt"
            FROM people.faculties ORDER BY lower(name)
        `);
        const departments = await this.db.query<Department>(`
            SELECT id, name, faculty_id AS "facultyId", programme_duration_years AS "programmeDurationYears",
                   is_active AS "isActive", created_at AS "createdAt"
            FROM people.departments ORDER BY lower(name), faculty_id
        `);
        const halls = await this.db.query<Hall>(`
            SELECT id, name, residence_type AS "residenceType", is_active AS "isActive", created_at AS "createdAt"
            FROM people.halls ORDER BY lower(name)
        `);

        return { faculties: faculties.rows, departments: departments.rows, halls: halls.rows };
    }

    async save(record: ReferenceRecord, id?: string) {
        const name = record.name.trim();
        switch (record.kind) {
            case "faculties": {
                const result = id
                    ? await this.db.query<{ id: string }>(
                        "UPDATE people.faculties SET name = $1 WHERE id = $2 RETURNING id", [name, id])
                    : await this.db.query<{ id: string }>(
                        "INSERT INTO people.faculties (name) VALUES ($1) RETURNING id", [name]);
                return result.rows[0]?.id ?? null;
            }
            case "departments": {
                const faculty = await this.db.query(
                    "SELECT id FROM people.faculties WHERE id = $1 AND is_active FOR SHARE", [record.facultyId]);
                if (!faculty.rowCount) return null;

                const values = [name, record.facultyId, record.programmeDurationYears];
                const result = id
                    ? await this.db.query<{ id: string }>(`
                        UPDATE people.departments
                        SET name = $1, faculty_id = $2, programme_duration_years = $3
                        WHERE id = $4 RETURNING id
                    `, [...values, id])
                    : await this.db.query<{ id: string }>(`
                        INSERT INTO people.departments (name, faculty_id, programme_duration_years)
                        VALUES ($1, $2, $3) RETURNING id
                    `, values);
                return result.rows[0]?.id ?? null;
            }
            case "halls": {
                const result = id
                    ? await this.db.query<{ id: string }>(`
                        UPDATE people.halls SET name = $1, residence_type = $2 WHERE id = $3 RETURNING id
                    `, [name, record.residenceType, id])
                    : await this.db.query<{ id: string }>(`
                        INSERT INTO people.halls (name, residence_type) VALUES ($1, $2) RETURNING id
                    `, [name, record.residenceType]);
                return result.rows[0]?.id ?? null;
            }
        }
    }

    async findActiveDepartmentById(departmentId: string): Promise<Department | null> {
        const { rows } = await this.db.query<Department>(`
            SELECT d.id, d.faculty_id AS "facultyId", d.name,
                   d.programme_duration_years AS "programmeDurationYears",
                   d.is_active AS "isActive", d.created_at AS "createdAt"
            FROM people.departments d
            JOIN people.faculties f ON f.id = d.faculty_id
            WHERE d.id = $1 AND d.is_active AND f.is_active
            FOR SHARE OF d, f
        `, [departmentId]);

        return rows[0] ?? null;
    }

    async findActiveHallById(hallId: string): Promise<Hall | null> {
        const { rows } = await this.db.query<Hall>(`
            SELECT h.id, h.name, h.residence_type AS "residenceType",
                   h.is_active AS "isActive", h.created_at AS "createdAt"
            FROM people.halls h
            WHERE h.id = $1 AND h.is_active
            FOR SHARE OF h
        `, [hallId]);

        return rows[0] ?? null;
    }
}

export default PeopleReferenceRepository;
