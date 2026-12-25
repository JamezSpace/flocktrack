import type { NewPhoneNumber } from "./abstraction/person.domain.model.ts";
import { PersonInvariantError, PersonInvariantErrorCode } from "./person.domain.error.ts";

class PersonPolicy {
    static assertPhoneNumbers(phoneNumbers: readonly NewPhoneNumber[]): void {
        if (!phoneNumbers.length)
            throw new PersonInvariantError(
                PersonInvariantErrorCode.PHONE_NUMBER_REQUIRED,
                "At least one phone number is required."
            );

        const seen = new Set<string>();
        let primaryCount = 0;

        for (const { phoneNumber, isPrimary } of phoneNumbers) {
            if (!/^\+[1-9][0-9]{1,14}$/.test(phoneNumber))
                throw new PersonInvariantError(
                    PersonInvariantErrorCode.INVALID_PHONE_NUMBER,
                    "Phone numbers must be in E.164 format."
                );

            if (seen.has(phoneNumber))
                throw new PersonInvariantError(
                    PersonInvariantErrorCode.DUPLICATE_PHONE_NUMBER,
                    "Phone numbers must be unique."
                );

            seen.add(phoneNumber);
            if (isPrimary) primaryCount++;
        }

        if (primaryCount !== 1)
            throw new PersonInvariantError(
                PersonInvariantErrorCode.INVALID_PRIMARY_PHONE_COUNT,
                "Exactly one phone number must be primary."
            );
    }
}

export { PersonPolicy };
