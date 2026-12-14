import { Client, Pool } from "pg";

const createDatabaseClient = () => {
    return new Client({
        database: process.env.DB_NAME || '',
        password: process.env.DB_PASSWORD || '',
        connectionString: process.env.DB_CONN_STRING || ''
    })
}

const createDatabasePool = () => {
    return new Pool({
        database: process.env.DB_NAME || '',
        password: process.env.DB_PASSWORD || '',
        connectionString: process.env.DB_CONN_STRING || '',
        max: 10
    })
}

export { createDatabaseClient, createDatabasePool }