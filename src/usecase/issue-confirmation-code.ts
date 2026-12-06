import type { RunInTransaction } from './transaction.js'

export type IssueConfirmationCodeReq = {
    token: string;
    telegramUserId: string;
    telegramChatId: string;
}

export type IssueConfirmationCodeRes = {
    code: string;
    expiresAt: Date;
}

export type IssueConfirmationCodeUseCase = (
    input: IssueConfirmationCodeReq,
) => Promise<IssueConfirmationCodeRes>

export type CodeIssueErrorCode =
    | 'INVALID_LINK'
    | 'COMPLETED'
    | 'EXPIRED'
    | 'TELEGRAM_MISMATCH'
    | 'ALREADY_REGISTERED'
    | 'ATTEMPTS_EXHAUSTED'
    | 'RESEND_TOO_SOON'

export class CodeIssueError extends Error {
    readonly code: CodeIssueErrorCode
    readonly retryAfterMs: number | undefined

    constructor(
        code: CodeIssueErrorCode,
        retryAfterMs?: number,
    ) {
        super(code)

        this.name = 'CodeIssueError'
        this.code = code
        this.retryAfterMs = retryAfterMs
    }
}

type IssueConfirmationCodeDependencies = {
    runInTransaction: RunInTransaction;
    hashStartToken: (token: string) => string;
    generateCode: () => string;
    hashCode: (registrationId: string, code: string) => string;
    now: () => Date;
    codeTtlMs: number;
    resendCooldownMs: number;
    maxAttempts: number;
}

export function createIssueConfirmationCodeUseCase(
    deps: IssueConfirmationCodeDependencies,
): IssueConfirmationCodeUseCase {
    return async (input) => {
        const tokenHash = deps.hashStartToken(input.token)

        return deps.runInTransaction(async ({ registrations, users }) => {
            const request =
                await registrations.findByStartTokenHashForUpdate(tokenHash)

            if (!request) {
                throw new CodeIssueError('INVALID_LINK')
            }

            if (request.completedAt !== null) {
                throw new CodeIssueError('COMPLETED')
            }

            if (
                request.telegramUserId !== null &&
                request.telegramUserId !== input.telegramUserId
            ) {
                throw new CodeIssueError('TELEGRAM_MISMATCH')
            }

            if (request.attempts >= deps.maxAttempts) {
                throw new CodeIssueError('ATTEMPTS_EXHAUSTED')
            }

            if (
                await users.existsByEmail(request.email) ||
                await users.existsByTelegramId(input.telegramUserId)
            ) {
                throw new CodeIssueError('ALREADY_REGISTERED')
            }

            const now = deps.now()

            if (request.expiresAt.getTime() <= now.getTime()) {
                throw new CodeIssueError('EXPIRED')
            }

            if (request.lastSentAt !== null) {
                const retryAfterMs =
                    request.lastSentAt.getTime() +
                    deps.resendCooldownMs -
                    now.getTime()

                if (retryAfterMs > 0) {
                    throw new CodeIssueError(
                        'RESEND_TOO_SOON',
                        retryAfterMs
                    )
                }
            }

            const code = deps.generateCode()

            const codeExpiresAt = new Date(
                Math.min(
                    now.getTime() + deps.codeTtlMs,
                    request.expiresAt.getTime()
                )
            )

            await registrations.saveConfirmationCode({
                registrationId: request.id,
                telegramUserId: input.telegramUserId,
                telegramChatId: input.telegramChatId,
                codeHash: deps.hashCode(request.id, code),
                codeExpiresAt,
                issuedAt: now,
            })

            return {
                code,
                expiresAt: codeExpiresAt,
            }
        })
    }
}
