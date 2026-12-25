import type { RegisterPersonInput } from "../../model/people.service.model.ts";
import type { Person } from "../../../domain/abstraction/person.domain.model.ts";

interface I_PeopleService {
    registerPerson(input: RegisterPersonInput, firebaseUid: string): Promise<Person>;
}

export type { I_PeopleService };
