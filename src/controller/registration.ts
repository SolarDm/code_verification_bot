import type { FastifyReply, FastifyRequest } from 'fastify'
import {
    EmailAlreadyRegisteredError,
    type CreateRegistrationReq,
    type CreateRegistrationUseCase,
} from '../usecase/create-registration.js'
import {
    RegistrationConfirmationError,
    type ConfirmationErrorCode,
    type ConfirmRegistrationReq,
    type ConfirmRegistrationUseCase,
} from '../usecase/confirm-registration.js'

const confirmationStatusCodes: Record<ConfirmationErrorCode, number> = {
    REGISTRATION_NOT_FOUND: 404,
    COMPLETED: 409,
    EXPIRED: 410,
    CODE_NOT_ISSUED: 409,
    CODE_EXPIRED: 410,
    ATTEMPTS_EXHAUSTED: 429,
    INVALID_CODE: 400,
    ALREADY_REGISTERED: 409,
}

export function createRegistrationController(
    createRegistration: CreateRegistrationUseCase,
) {
    return async (
        req: FastifyRequest<{ Body: CreateRegistrationReq }>,
        rep: FastifyReply,
    ) => {
        try {
            const result = await createRegistration(req.body)

            rep.code(201)

            return result
        } catch (error) {
            if (error instanceof EmailAlreadyRegisteredError) {
                rep.code(409)

                return {
                    error: 'EMAIL_ALREADY_REGISTERED',
                }
            }

            req.log.error(error, 'Failed to create registration')
            rep.code(500)

            return {
                error: 'INTERNAL_ERROR',
            }
        }
    }
}

export function createConfirmRegistrationController(
    confirmRegistration: ConfirmRegistrationUseCase,
) {
    return async (
        req: FastifyRequest<{ Body: ConfirmRegistrationReq }>,
        rep: FastifyReply,
    ) => {
        try {
            const result = await confirmRegistration(req.body)
            rep.code(200)
            return result
        } catch (error) {
            if (error instanceof RegistrationConfirmationError) {
                rep.code(confirmationStatusCodes[error.code])

                return {
                    error: error.code,
                    attemptsRemaining: error.attemptsRemaining,
                }
            }

            req.log.error(error, 'Failed to confirm registration')
            rep.code(500)

            return { error: 'INTERNAL_ERROR' }
        }
    }
}
