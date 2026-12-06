import Fastify, {type FastifyInstance} from 'fastify';
import {
    createRegistrationController,
    createConfirmRegistrationController,
} from '../controller/registration.js'
import type {
    CreateRegistrationReq,
    CreateRegistrationUseCase,
} from '../usecase/create-registration.js'
import type {
    ConfirmRegistrationReq,
    ConfirmRegistrationUseCase,
} from '../usecase/confirm-registration.js'

type HttpServerDependencies = {
    checkDb: () => Promise<void>;
    createRegistration: CreateRegistrationUseCase;
    confirmRegistration: ConfirmRegistrationUseCase;
}

export function createHttpServer(
    deps: HttpServerDependencies
): FastifyInstance {
    const server = Fastify({
        logger: true,
        ajv: {
            customOptions: {
                coerceTypes: false,
                removeAdditional: false,
            },
        },
    })

    server.get('/health', async (req, rep) => {
        try {
            await deps.checkDb()

            return {
                status: 'ok',
            }
        } catch (err) {
            req.log.error(err, 'Database is not ready')
            rep.code(503)

            return {
                status: 'unavailable',
            }
        }
    })

    server.post<{ Body: CreateRegistrationReq }>(
        '/auth/register',
        {
            schema: {
                body: {
                    type: 'object',
                    additionalProperties: false,
                    required: ['email', 'password'],
                    properties: {
                        email: {
                            type: 'string',
                            format: 'email',
                            maxLength: 254,
                        },
                        password: {
                            type: 'string',
                            minLength: 8,
                            maxLength: 128,
                        },
                    },
                },
            },
        },
        createRegistrationController(deps.createRegistration)
    )

    server.post<{ Body: ConfirmRegistrationReq }>(
        '/auth/verify',
        {
            schema: {
                body: {
                    type: 'object',
                    additionalProperties: false,
                    required: ['registrationId', 'code'],
                    properties: {
                        registrationId: {
                            type: 'string',
                            format: 'uuid',
                        },
                        code: {
                            type: 'string',
                            minLength: 6,
                            maxLength: 6,
                            pattern: '^[0-9]{6}$',
                        },
                    },
                },
            },
        },
        createConfirmRegistrationController(deps.confirmRegistration),
    )

    return server
}
