import { Pool, type PoolConfig } from 'pg'

export function createDb(config: PoolConfig) {
    const pool = new Pool(config)

    return {
        pool,

        async checkConnection(): Promise<void> {
            await pool.query('select 1')
        },

        async close(): Promise<void> {
            await pool.end()
        }
    }
}
