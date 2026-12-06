import type { RunInTransaction } from './transaction.js'

export type ConfirmRegistrationReq = {
    registrationId: string;
    code: string;
}

export type ConfirmedRegistrationRes = {
    userId: string;
    status: 'confirmed';
}

export type ConfirmationErrorCode =
    | 'REGISTRATION_NOT_FOUND'
    | 'COMPLETED'
    | 'EXPIRED'
    | 'CODE_NOT_ISSUED'
    | 'CODE_EXPIRED'
    | 'ATTEMPTS_EXHAUSTED'
    | 'INVALID_CODE'
    | 'ALREADY_REGISTERED'

export class RegistrationConfirmationError extends Error {
    readonly code: ConfirmationErrorCode
    readonly attemptsRemaining: number | undefined

    constructor(code: ConfirmationErrorCode, attemptsRemaining?: number) {
        super(code)
        this.name = 'RegistrationConfirmationError'
        this.code = code
        this.attemptsRemaining = attemptsRemaining
    }
}

type ConfirmationOutcome =
    | { ok: true; userId: string }
    | { ok: false; code: ConfirmationErrorCode; attemptsRemaining?: number }

type ConfirmRegistrationDependencies = {
    runInTransaction: RunInTransaction;
    verifyCode: (registrationId: string, code: string, expectedHash: string) => boolean;
    now: () => Date;
    maxAttempts: number;
}

export type ConfirmRegistrationUseCase = (
    input: ConfirmRegistrationReq,
) => Promise<ConfirmedRegistrationRes>

export function createConfirmRegistrationUseCase(
    deps: ConfirmRegistrationDependencies,
): ConfirmRegistrationUseCase {
    return async (input) => {
        const outcome = await deps.runInTransaction<ConfirmationOutcome>(
            async ({ registrations, users }) => {
                const request = await registrations.findByIdForUpdate(input.registrationId)

                if (!request) {
                    return { ok: false, code: 'REGISTRATION_NOT_FOUND' }
                }

                if (request.completedAt !== null) {
                    return { ok: false, code: 'COMPLETED' }
                }

                const now = deps.now()

                if (request.expiresAt.getTime() <= now.getTime()) {
                    return { ok: false, code: 'EXPIRED' }
                }

                if (
                    request.telegramUserId === null ||
                    request.telegramChatId === null ||
                    request.codeHash === null ||
                    request.codeExpiresAt === null
                ) {
                    return { ok: false, code: 'CODE_NOT_ISSUED' }
                }

                if (request.attempts >= deps.maxAttempts) {
                    return { ok: false, code: 'ATTEMPTS_EXHAUSTED', attemptsRemaining: 0 }
                }

                if (request.codeExpiresAt.getTime() <= now.getTime()) {
                    return { ok: false, code: 'CODE_EXPIRED' }
                }

                if (!deps.verifyCode(request.id, input.code, request.codeHash)) {
                    const attempts = await registrations.incrementAttempts(request.id)

                    return {
                        ok: false,
                        code: attempts >= deps.maxAttempts ? 'ATTEMPTS_EXHAUSTED' : 'INVALID_CODE',
                        attemptsRemaining: Math.max(0, deps.maxAttempts - attempts),
                    }
                }

                const user = await users.create({
                    email: request.email,
                    passwordHash: request.passwordHash,
                    telegramUserId: request.telegramUserId,
                })

                if (!user) {
                    return { ok: false, code: 'ALREADY_REGISTERED' }
                }

                await registrations.markCompleted(request.id, now)

                return { ok: true, userId: user.id }
            },
        )

        if (!outcome.ok) {
            throw new RegistrationConfirmationError(outcome.code, outcome.attemptsRemaining)
        }

        return { userId: outcome.userId, status: 'confirmed' }
    }
}
