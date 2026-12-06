import type { Queryable } from './queryable.js'

export type CreateRegistrationData = {
    email: string;
    passwordHash: string;
    startTokenHash: string;
    expiresAt: Date;
}

export type CreatedRegistration = {
    id: string;
    email: string;
    expiresAt: Date;
}

export type RegistrationRequest = {
    id: string;
    email: string;
    passwordHash: string;
    startTokenHash: string;

    telegramUserId: string | null;
    telegramChatId: string | null;

    codeHash: string | null;
    attempts: number;

    expiresAt: Date;
    codeExpiresAt: Date | null;
    lastSentAt: Date | null;
    completedAt: Date | null;
}

export type SaveConfirmationCodeData = {
    registrationId: string;
    telegramUserId: string;
    telegramChatId: string;
    codeHash: string;
    codeExpiresAt: Date;
    issuedAt: Date;
}

export type RegistrationRepository = {
    create(data: CreateRegistrationData): Promise<CreatedRegistration>;

    findByIdForUpdate(id: string): Promise<RegistrationRequest | null>;

    findByStartTokenHashForUpdate(
        tokenHash: string,
    ): Promise<RegistrationRequest | null>;

    saveConfirmationCode(
        data: SaveConfirmationCodeData,
    ): Promise<void>;

    incrementAttempts(id: string): Promise<number>;

    markCompleted(id: string, completedAt: Date): Promise<void>;
}

const registrationColumns = `
    id,
    email,
    password_hash AS "passwordHash",
    start_token_hash AS "startTokenHash",
    telegram_user_id AS "telegramUserId",
    telegram_chat_id AS "telegramChatId",
    code_hash AS "codeHash",
    attempts,
    expires_at AS "expiresAt",
    code_expires_at AS "codeExpiresAt",
    last_sent_at AS "lastSentAt",
    completed_at AS "completedAt"
`

export function createRegistrationRepository(
    db: Queryable
): RegistrationRepository {
    return {
        async create(
            data: CreateRegistrationData
        ): Promise<CreatedRegistration> {
            const res = await db.query<CreatedRegistration>(
                `
                    insert into registration_requests (
                        email,
                        password_hash,
                        start_token_hash,
                        expires_at
                    )
                    values ($1, $2, $3, $4)
                    returning
                        id,
                        email,
                        expires_at AS "expiresAt"
                `,
                [
                    data.email,
                    data.passwordHash,
                    data.startTokenHash,
                    data.expiresAt,
                ]
            )

            const reg = res.rows[0]

            if (!reg) {
                throw new Error('Registration was not created')
            }

            return reg
        },

        async findByIdForUpdate(
            id: string,
        ): Promise<RegistrationRequest | null> {
            const result = await db.query<RegistrationRequest>(
                `
                    SELECT ${registrationColumns}
                    FROM registration_requests
                    WHERE id = $1
                    FOR UPDATE
                `,
                [id],
            )

            return result.rows[0] ?? null
        },

        async findByStartTokenHashForUpdate(
            tokenHash: string,
        ): Promise<RegistrationRequest | null> {
            const result = await db.query<RegistrationRequest>(
                `
                    SELECT ${registrationColumns}
                    FROM registration_requests
                    WHERE start_token_hash = $1
                    FOR UPDATE
                `,
                [tokenHash],
            )

            return result.rows[0] ?? null
        },

        async saveConfirmationCode(
            data: SaveConfirmationCodeData,
        ): Promise<void> {
            const result = await db.query(
                `
                    UPDATE registration_requests
                    SET
                        telegram_user_id = $2,
                        telegram_chat_id = $3,
                        code_hash = $4,
                        code_expires_at = $5,
                        last_sent_at = $6
                    WHERE id = $1
                    RETURNING id
                `,
                [
                    data.registrationId,
                    data.telegramUserId,
                    data.telegramChatId,
                    data.codeHash,
                    data.codeExpiresAt,
                    data.issuedAt,
                ],
            )

            if (result.rowCount !== 1) {
                throw new Error('Registration was not updated')
            }
        },

        async incrementAttempts(id: string): Promise<number> {
            const result = await db.query<{ attempts: number }>(
                `
                    UPDATE registration_requests
                    SET attempts = attempts + 1
                    WHERE id = $1
                    RETURNING attempts
                `,
                [id],
            )

            const row = result.rows[0]

            if (!row) {
                throw new Error('Registration attempts were not updated')
            }

            return row.attempts
        },

        async markCompleted(id: string, completedAt: Date): Promise<void> {
            const result = await db.query(
                `
                    UPDATE registration_requests
                    SET
                        completed_at = $2,
                        code_hash = NULL,
                        code_expires_at = NULL
                    WHERE id = $1 AND completed_at IS NULL
                    RETURNING id
                `,
                [id, completedAt],
            )

            if (result.rowCount !== 1) {
                throw new Error('Registration was not completed')
            }
        },
    }
}
