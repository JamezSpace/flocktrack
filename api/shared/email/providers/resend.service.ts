import type { EmailConfig } from "../../../config/email.config.ts";
import type { I_EmailService, SendEmailInput, SendEmailResult } from "../email.service.interface.ts";
import { EmailRejected, EmailUnavailable, InvalidEmail } from "../email.errors.ts";

class ResendService implements I_EmailService {
    constructor(
        private readonly config: EmailConfig,
        private readonly request: typeof fetch = fetch
    ) {}

    async send(input: SendEmailInput): Promise<SendEmailResult> {
        const { subject, text, html, replyTo, idempotencyKey } = input;
        const to = Array.isArray(input.to) ? input.to : [input.to];

        if (!to.length || to.some(address => !address.trim()) || !subject.trim()) 
            throw new InvalidEmail("A recipient and subject are required.");

        if (!text?.trim() && !html?.trim())
            throw new InvalidEmail("Text or HTML content is required.");

        const headers = new Headers({
            Authorization: `Bearer ${this.config.apiKey}`,
            "Content-Type": "application/json"
        });

        if (idempotencyKey !== undefined) {
            if (!idempotencyKey.trim() || idempotencyKey.length > 256 || /[^ -~]/.test(idempotencyKey))
                throw new InvalidEmail("Invalid idempotency key.");

            headers.set("Idempotency-Key", idempotencyKey);
        }

        try {
            const response = await this.request("https://api.resend.com/emails", {
                method: "POST",
                headers,
                redirect: "error",
                signal: AbortSignal.timeout(this.config.timeoutMs),
                body: JSON.stringify({
                    from: this.config.from,
                    to,
                    subject,
                    text,
                    html,
                    reply_to: replyTo
                })
            });

            if (!response.ok) {
                if (response.status === 409) {
                    const conflict: unknown = await response.json();
                    if (conflict && typeof conflict === "object" && "name" in conflict &&
                        conflict.name === "concurrent_idempotent_requests")
                        throw new EmailUnavailable("An identical email request is in progress.");

                    throw new EmailRejected(response.status);
                }

                await response.body?.cancel();

                if (response.status === 429 || response.status === 408 || response.status >= 500)
                    throw new EmailUnavailable("The email provider is temporarily unavailable.");

                throw new EmailRejected(response.status);
            }

            const data: unknown = await response.json();

            if (!data || typeof data !== "object" || !("id" in data) ||
                typeof data.id !== "string" || !data.id.trim())
                throw new EmailUnavailable("The email provider returned no message ID.");

            return { messageId: data.id };
        } catch (error) {
            if (error instanceof EmailRejected || error instanceof EmailUnavailable) throw error;

            throw new EmailUnavailable("Email acceptance could not be confirmed.", { cause: error });
        }
    }
}

export default ResendService;
