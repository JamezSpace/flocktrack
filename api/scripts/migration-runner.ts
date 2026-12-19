import path from "node:path";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { createDatabasePool } from "./postgres-client.ts";
import { createTransactionManager, type TransactionManager } from "./transaction-manager.ts";

const migrationFilesPath = path.join(import.meta.dirname, "../db/migrations");

const loadMigrationFiles = async () => {
    const entries = await readdir(migrationFilesPath, { withFileTypes: true });
    const filenames = entries
        .filter(entry => entry.isFile() && entry.name.endsWith(".sql"))
        .map(entry => entry.name)
        .sort();

    const migrations = [];
    for (const filename of filenames) {
        const contents = await readFile(path.join(migrationFilesPath, filename), "utf8");
        const sql = contents.replace(/\r\n/g, "\n");
        if (!sql.trim()) throw new Error(`Empty migration: ${filename}`);

        const checksum = createHash("sha256").update(sql).digest("hex");
        migrations.push({ filename, sql, checksum });
    }

    return migrations;
};

const runMigrations = async (transactionManager: TransactionManager) => {
    const migrations = await loadMigrationFiles();

    return transactionManager.withTransaction(async client => {
        // PostgreSQL releases this lock automatically on commit or rollback.
        const lock = await client.query(
            "SELECT pg_try_advisory_xact_lock(hashtext('flocktrack:migrations')) AS acquired"
        );
        if (!lock.rows[0].acquired) throw new Error("Another migration runner is active.");

        await client.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                filename TEXT PRIMARY KEY,
                checksum TEXT NOT NULL,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        `);

        const applied = await client.query<{ filename: string; checksum: string }>(
            'SELECT filename, checksum FROM schema_migrations ORDER BY filename COLLATE "C"'
        );

        // The applied files must still be the first files in the same order.
        for (const [index, row] of applied.rows.entries()) {
            const file = migrations[index];
            if (file?.filename !== row.filename || file.checksum !== row.checksum) {
                throw new Error(
                    `Migration history differs at ${row.filename}. Restore the original files and append new migrations.`
                );
            }
        }

        const pending = migrations.slice(applied.rows.length);
        for (const { filename, sql, checksum } of pending) {
            console.log(`Applying ${filename}`);
            await client.query(sql);
            await client.query(
                "INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)",
                [filename, checksum]
            );
        }
        return pending.length;
    });
};

if (import.meta.main) {
    const pool = createDatabasePool();

    try {
        if (!process.env.DB_CONN_STRING && !process.env.DB_NAME && !process.env.PGDATABASE) {
            throw new Error("Set DB_CONN_STRING, DB_NAME or PGDATABASE before migrating.");
        }

        const transactionManager = createTransactionManager(pool);
        const count = await runMigrations(transactionManager);
        console.log(count ? `Applied ${count} migration(s).` : "Database is up to date.");
    } catch (error) {
        console.error("Migration failed:", error);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}

export { loadMigrationFiles, runMigrations };
