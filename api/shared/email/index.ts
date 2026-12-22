import { getEmailConfig } from "../../config/email.config.ts";
import { EmailRejected, EmailUnavailable, InvalidEmail } from "./email.errors.ts";
import type { I_EmailService, SendEmailInput, SendEmailResult } from "./email.service.interface.ts";
import ResendService from "./providers/resend.service.ts";

function createEmailService(): I_EmailService {
    return new ResendService(getEmailConfig());
}

export { createEmailService, EmailRejected, EmailUnavailable, InvalidEmail };
export type { I_EmailService, SendEmailInput, SendEmailResult };
