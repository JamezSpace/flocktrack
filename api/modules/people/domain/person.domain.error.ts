const PersonInvariantErrorCode = {
    PHONE_NUMBER_REQUIRED: "PHONE_NUMBER_REQUIRED",
    INVALID_PHONE_NUMBER: "INVALID_PHONE_NUMBER",
    DUPLICATE_PHONE_NUMBER: "DUPLICATE_PHONE_NUMBER",
    INVALID_PRIMARY_PHONE_COUNT: "INVALID_PRIMARY_PHONE_COUNT"
} as const;

type PersonInvariantErrorCodeType =
    typeof PersonInvariantErrorCode[
        keyof typeof PersonInvariantErrorCode
    ];

class PersonInvariantError extends Error {
    constructor(
        readonly code: PersonInvariantErrorCodeType,
        message: string
    ) {
        super(message);
        this.name = "PersonInvariantError";
    }
}

export {
    PersonInvariantError,
    PersonInvariantErrorCode
};
export type { PersonInvariantErrorCodeType };