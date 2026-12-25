import type { PoolClient } from "pg";
import type { I_PeopleReferenceRepository } from "../abstraction/reference-data.repository.interface.ts";
import type { Department, Hall } from "../../domain/abstraction/reference-data.domain.model.ts";

class PeopleReferenceRepository implements I_PeopleReferenceRepository {
    // Use the registration transaction's client so shared locks last through person creation.
    constructor(private readonly db: PoolClient) {}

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
