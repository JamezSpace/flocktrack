import type { ReferenceInput } from "../../model/reference-data.service.model.ts";
import type { ReferenceData } from "../../../domain/abstraction/reference-data.domain.model.ts";
import type { RegisterPersonInput } from "../../model/people.service.model.ts";
import type { Person } from "../../../domain/abstraction/person.domain.model.ts";

interface I_PeopleService {
    listReferenceData(firebaseUid: string): Promise<ReferenceData>;

    saveReferenceData(input: ReferenceInput, firebaseUid: string, id?: string): Promise<string>;

    registerPerson(input: RegisterPersonInput, firebaseUid: string): Promise<Person>;
}

export type { I_PeopleService };
