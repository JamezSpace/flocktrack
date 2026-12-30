import type { Department, Hall, ReferenceData, ReferenceRecord } from "../../domain/abstraction/reference-data.domain.model.ts";

interface I_PeopleReferenceRepository {
    list(): Promise<ReferenceData>;

    save(record: ReferenceRecord, id?: string): Promise<string | null>;

    // Both the department and its faculty must be active.
    findActiveDepartmentById(departmentId: string): Promise<Department | null>;

    findActiveHallById(hallId: string): Promise<Hall | null>;
}

export type { I_PeopleReferenceRepository };
