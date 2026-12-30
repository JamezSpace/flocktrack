import type { FastifyReply, FastifyRequest } from "fastify";
import { PersonInvariantError } from "../domain/person.domain.error.ts";
import { InvalidPersonRegistration, PhoneNumberConflict, ReferenceConflict, ReferenceUnavailable } from "../application/errors/people.errors.ts";
import {
    IdentityAccessDenied,
    IdentityNotFound,
    IdentityUnavailable
} from "../../identity/application/errors/identity.errors.ts";
import { mapIdentityError } from "../../identity/presentation/identity.error-mapper.ts";

function mapPeopleError(error: unknown, request: FastifyRequest, reply: FastifyReply) {
    if (error instanceof ReferenceConflict)
        return reply.code(409).send({ code: "REFERENCE_CONFLICT", message: error.message });

    if (error instanceof ReferenceUnavailable)
        return reply.code(404).send({ code: "REFERENCE_UNAVAILABLE", message: error.message });

    if (error instanceof PersonInvariantError)
        return reply.code(400).send({ code: error.code, message: error.message });

    if (error instanceof InvalidPersonRegistration)
        return reply.code(400).send({ code: "INVALID_PERSON_REGISTRATION", message: error.message });

    if (error instanceof PhoneNumberConflict)
        return reply.code(409).send({ code: "PHONE_NUMBER_CONFLICT", message: error.message });

    if (error instanceof IdentityAccessDenied || error instanceof IdentityNotFound ||
        error instanceof IdentityUnavailable)
        return mapIdentityError(error, request, reply);

    // Database error details may include contact information.
    const frames = error instanceof Error
        ? error.stack?.split("\n").filter(line => line.startsWith("    at "))
        : undefined;

    request.log.error({ frames }, "People operation failed.");

    return reply.code(500).send({
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred."
    });
}

export { mapPeopleError };
