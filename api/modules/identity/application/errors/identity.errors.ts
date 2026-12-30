class IdentityAccessDenied extends Error {}
class IdentityPending extends IdentityAccessDenied {}
class InvalidInvitation extends Error {}
class IdentityNotFound extends Error {}
class InvitationNotFound extends Error {}
class InvitationConflict extends Error {}
class IdentityUnavailable extends Error {}

const unavailableCodes = new Set([
    "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EAI_AGAIN",
    "08001", "08006", "53300", "57P01", "57P02", "57P03",
    "app/network-error", "app/network-timeout", "auth/too-many-requests"
]);

function translateIdentityError(error: unknown): never {
    if (!error || typeof error !== "object" || !("code" in error)) throw error;

    const duplicateEmail = error.code === "23505" && "constraint" in error &&
        (error.constraint === "users_email_unique" ||
         error.constraint === "provisioning_active_email_unique");

    if (duplicateEmail || error.code === "auth/email-already-exists")
        throw new InvitationConflict("Invitation conflict.", { cause: error });

    if (error.code === "auth/invalid-email")
        throw new InvalidInvitation("A valid email address is required.", { cause: error });

    if (typeof error.code === "string" && unavailableCodes.has(error.code))
        throw new IdentityUnavailable("Identity dependency unavailable.", { cause: error });

    throw error;
}

export {
    IdentityAccessDenied,
    IdentityPending,
    InvalidInvitation,
    IdentityNotFound,
    InvitationNotFound,
    InvitationConflict,
    IdentityUnavailable,
    translateIdentityError
};
