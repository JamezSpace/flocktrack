import type { FastifyReply, FastifyRequest } from "fastify";
import {
    IdentityAccessDenied,
    InvalidInvitation,
    IdentityNotFound,
    InvitationNotFound,
    InvitationConflict,
    IdentityUnavailable
} from "../application/errors/identity.errors.ts";

function mapIdentityError(error: unknown, request: FastifyRequest, reply: FastifyReply) {
    if (error instanceof InvalidInvitation) {
        return reply.code(400).send({
            code: "INVALID_INVITATION",
            message: error.message
        });
    }

    if (error instanceof IdentityAccessDenied) {
        return reply.code(403).send({
            code: "ACCESS_DENIED",
            message: error.message
        });
    }

    if (error instanceof IdentityNotFound) {
        return reply.code(404).send({
            code: "IDENTITY_NOT_FOUND",
            message: "Identity could not be found."
        });
    }

    if (error instanceof InvitationNotFound) {
        return reply.code(404).send({
            code: "INVITATION_NOT_FOUND",
            message: "Invitation could not be found."
        });
    }

    if (error instanceof InvitationConflict) {
        return reply.code(409).send({
            code: "INVITATION_CONFLICT",
            message: "An account or unresolved invitation already exists."
        });
    }

    if (error instanceof IdentityUnavailable) {
        return reply.code(503).send({
            code: "IDENTITY_UNAVAILABLE",
            message: "The identity service is temporarily unavailable."
        });
    }

    // provider messages and database details can contain personal data.
    const frames = error instanceof Error
        ? error.stack?.split("\n").filter(line => line.startsWith("    at "))
        : undefined;

    request.log.error({ frames }, "Identity operation failed.");

    return reply.code(500).send({
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred."
    });
}

export { mapIdentityError };
