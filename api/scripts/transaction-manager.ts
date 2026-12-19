import type { Pool, PoolClient } from "pg";

const createTransactionManager = (pool: Pool) => {
    const withTransaction = async <T>(
        callback: (client: PoolClient) => Promise<T>
    ): Promise<T> => {
        const client = await pool.connect();
        let destroyClient = false;

        try {
            await client.query("BEGIN");

            const result = await callback(client);

            await client.query("COMMIT");

            return result;
        } catch (error) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                destroyClient = true;

                console.error(
                    "Transaction rollback failed:",
                    rollbackError
                );
            }

            throw error;
        } finally {
            client.release(destroyClient);
        }
    };

    return { withTransaction };
};

type TransactionManager = ReturnType<
    typeof createTransactionManager
>;

export { createTransactionManager };
export type { TransactionManager };