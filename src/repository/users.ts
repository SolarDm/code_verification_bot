import type { Queryable } from './queryable.js'

export type CreateUserData = {
    email: string;
    passwordHash: string;
    telegramUserId: string;
}

export type CreatedUser = {
    id: string;
}

export type UserRepository = {
    existsByEmail(email: string): Promise<boolean>;
    existsByTelegramId(telegramUserId: string): Promise<boolean>;
    create(data: CreateUserData): Promise<CreatedUser | null>;
}

export function createUserRepository(db: Queryable): UserRepository {
    return {
        async existsByEmail(email: string): Promise<boolean> {
            const result = await db.query<{ exists: boolean }>(
                `
                    select exists (
                        select 1
                        from users
                        where email = $1
                    ) as "exists"
                `,
                [email],
            )

            const row = result.rows[0]

            if (!row) {
                throw new Error('Could not check whether email is registered')
            }

            return row.exists
        },

        async create(data: CreateUserData): Promise<CreatedUser | null> {
            const result = await db.query<CreatedUser>(
                `
                    INSERT INTO users (email, password_hash, telegram_user_id)
                    VALUES ($1, $2, $3)
                    ON CONFLICT DO NOTHING
                    RETURNING id
                `,
                [data.email, data.passwordHash, data.telegramUserId],
            )

            return result.rows[0] ?? null
        },

        async existsByTelegramId(
            telegramUserId: string,
        ): Promise<boolean> {
            const result = await db.query<{ exists: boolean }>(
                `
                    SELECT EXISTS (
                        SELECT 1
                        FROM users
                        WHERE telegram_user_id = $1
                    ) AS "exists"
                `,
                [telegramUserId],
            )

            const row = result.rows[0]

            if (!row) {
                throw new Error('Could not check whether Telegram account is registered')
            }

            return row.exists
        },
    }
}
