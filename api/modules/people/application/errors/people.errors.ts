class InvalidPersonRegistration extends Error {}
class PhoneNumberConflict extends Error {}

function translatePeopleError(error: unknown): never {
    if (error && typeof error === "object" &&
        "code" in error && error.code === "23505" &&
        "constraint" in error && error.constraint === "phone_numbers_phone_number_key") {
        throw new PhoneNumberConflict(
            "One or more phone numbers are already registered.",
            { cause: error }
        );
    }

    throw error;
}

class ReferenceConflict extends Error {}
class ReferenceUnavailable extends Error {}

export { ReferenceConflict, ReferenceUnavailable, InvalidPersonRegistration, PhoneNumberConflict, translatePeopleError };
