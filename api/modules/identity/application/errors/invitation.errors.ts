import { EmailRejected, EmailUnavailable, InvalidEmail } from "../../../../shared/email/email.errors.ts";

type DeliveryFailure =
    | "SETUP_LINK_GENERATION_FAILED"
    | "EMAIL_REJECTED"
    | "EMAIL_UNAVAILABLE"
    | "EMAIL_DELIVERY_FAILED";

function deliveryFailureCode(error: unknown): DeliveryFailure {
    if (error instanceof EmailRejected || error instanceof InvalidEmail) return "EMAIL_REJECTED";
    if (error instanceof EmailUnavailable) return "EMAIL_UNAVAILABLE";

    return "EMAIL_DELIVERY_FAILED";
}

export { deliveryFailureCode };
export type { DeliveryFailure };
