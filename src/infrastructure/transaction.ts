import type { Pool } from 'pg'
import { createRegistrationRepository } from '../repository/registration.js'
import { createUserRepository } from '../repository/users.js'
import type {
    RunInTransaction,
    TransactionRepositories,
} from '../usecase/transaction.js'

export function createTransactionRunner(
    pool: Pool,
): RunInTransaction {
    return async function runInTransaction<T>(
        action: (repos: TransactionRepositories) => Promise<T>,
    ): Promise<T> {
        const client = await pool.connect()
        let discardClient = false

        try {
            await client.query('BEGIN')

            const result = await action({
                registrations: createRegistrationRepository(client),
                users: createUserRepository(client),
            })

            await client.query('COMMIT')

            return result
        } catch (error) {
            try {
                await client.query('ROLLBACK')
            } catch (rollbackError) {
                discardClient = true

                throw new AggregateError(
                    [error, rollbackError],
                    'Transaction failed and rollback failed',
                )
            }

            throw error
        } finally {
            client.release(discardClient)
        }
    }
}
