function getEmailConfig(source: NodeJS.ProcessEnv = process.env) {
    const apiKey = source.RESEND_API_KEY?.trim();
    const from = source.EMAIL_FROM?.trim();

    if (!apiKey) throw new Error("Missing required environment variable: RESEND_API_KEY");
    if (!from) throw new Error("Missing required environment variable: EMAIL_FROM");

    const timeoutMs = Number(source.EMAIL_TIMEOUT_MS ?? 10_000);
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647)
        throw new Error("Invalid EMAIL_TIMEOUT_MS configuration");

    return { apiKey, from, timeoutMs };
}

type EmailConfig = ReturnType<typeof getEmailConfig>;

export { getEmailConfig };
export type { EmailConfig };
