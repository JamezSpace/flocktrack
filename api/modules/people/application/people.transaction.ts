import type { I_PersonRepository } from "../infrastructure/abstraction/person.repository.interface.ts";
import type { I_PeopleReferenceRepository } from "../infrastructure/abstraction/reference-data.repository.interface.ts";

interface PeopleTransactionRepositories {
    persons: I_PersonRepository;
    referenceData: I_PeopleReferenceRepository;
}

type WithPeopleTransaction = <T>(
    callback: (repositories: PeopleTransactionRepositories) => Promise<T>
) => Promise<T>;

export type { PeopleTransactionRepositories, WithPeopleTransaction };
