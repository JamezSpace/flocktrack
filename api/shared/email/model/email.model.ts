type EmailContent =
    | { text: string; html?: string }
    | { html: string; text?: string };

type SendEmailInput = EmailContent & {
    to: string | string[];
    subject: string;
    replyTo?: string;
    idempotencyKey?: string;
};

export type { EmailContent, SendEmailInput }