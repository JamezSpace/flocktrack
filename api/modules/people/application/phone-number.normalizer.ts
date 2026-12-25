import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { PersonInvariantError, PersonInvariantErrorCode } from "../domain/person.domain.error.ts";

function normalizePhoneNumber(value: string): string {
    const phone = parsePhoneNumberFromString(value.trim(), {
        defaultCountry: "NG",
        extract: false
    });

    if (!phone || phone.ext || !phone.isValid())
        throw new PersonInvariantError(
            PersonInvariantErrorCode.INVALID_PHONE_NUMBER,
            "A valid phone number without an extension is required."
        );

    return phone.number;
}

export { normalizePhoneNumber };
