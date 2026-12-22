import type { SendEmailInput } from "./model/email.model.ts";

interface SendEmailResult {
    messageId: string;
}

interface I_EmailService {
    send(input: SendEmailInput): Promise<SendEmailResult>;
}

export type { I_EmailService, SendEmailInput, SendEmailResult };
