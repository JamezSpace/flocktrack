import type { NewPerson, Person } from "../../domain/abstraction/person.domain.model.ts";

interface I_PersonRepository {
    // Persist the person, phone numbers, optional student profile and residence atomically.
    create(person: NewPerson, registeredBy: string): Promise<Person>;

    findById(personId: string): Promise<Person | null>;

    // Match both primary and secondary numbers.
    findByPhoneNumber(normalizedPhoneNumber: string): Promise<Person | null>;
}

export type { I_PersonRepository };
