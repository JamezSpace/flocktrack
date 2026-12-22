import { IdentityUnavailable } from "./identity.errors.ts";

class AttemptsExhausted extends Error {}
class LeaseLost extends IdentityUnavailable {}
class IdentityConflict extends Error {}

const errorCode = (error: unknown) =>
    error && typeof error === "object" && "code" in error ? error.code : undefined;

const permanentCodes = new Set([
    "auth/email-already-exists", "auth/uid-already-exists",
    "auth/invalid-email", "auth/invalid-uid", "23505", "23503", "23514"
]);

// Only persist known codes. Provider messages may include personal data.
function permanentFailureCode(error: unknown) {
    if (error instanceof AttemptsExhausted) return "ATTEMPTS_EXHAUSTED";
    if (error instanceof IdentityConflict) return "IDENTITY_MISMATCH";

    const code = errorCode(error);
    return typeof code === "string" && permanentCodes.has(code) ? code : null;
}

export { AttemptsExhausted, LeaseLost, IdentityConflict, errorCode, permanentFailureCode };
