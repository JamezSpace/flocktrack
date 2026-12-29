function requireEnv(key: string): string {
    const value = process.env[key];

    if (!value?.trim()) {
        throw new Error(
            `Missing required environment variable: ${key}`
        );
    }

    return value;
}

const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Invalid PORT configuration");
}

const nodeEnv = process.env.NODE_ENV ?? "development";
const defaultOrigins = nodeEnv === "development" ? "http://localhost:4200" : "";

const env = Object.freeze({
    NODE_ENV: nodeEnv,
    CORS_ORIGINS: (process.env.CORS_ORIGINS ?? defaultOrigins)
        .split(",")
        .map(origin => origin.trim())
        .filter(Boolean),
    HOST: process.env.HOST ?? "0.0.0.0",
    PORT: port,
    DB_CONN_STRING: requireEnv("DB_CONN_STRING"),
    FIREBASE_PROJECT_ID: requireEnv("FIREBASE_PROJECT_ID"),
    FIREBASE_CLIENT_EMAIL: requireEnv("FIREBASE_CLIENT_EMAIL"),
    FIREBASE_PRIVATE_KEY: requireEnv("FIREBASE_PRIVATE_KEY").replace(/\\n/g, "\n"),
});

export { env };
