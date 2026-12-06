import type { RegistrationRepository } from '../repository/registration.js'
import type { UserRepository } from '../repository/users.js'

export type CreateRegistrationReq = {
    email: string;
    password: string;
}

export type CreatedRegistrationRes = {
    registrationId: string;
    telegramUrl: string;
    expiresAt: Date;
}

type CreateRegistrationDependencies = {
    registrations: RegistrationRepository;
    users: UserRepository;
    hashPassword: (password: string) => Promise<string>;
    createToken: () => { value: string; hash: string };
    botUsername: string;
    registrationTtlMs: number;
}

export type CreateRegistrationUseCase = (
    input: CreateRegistrationReq,
) => Promise<CreatedRegistrationRes>


export class EmailAlreadyRegisteredError extends Error {
    constructor() {
        super('Email is already registered')
        this.name = 'EmailAlreadyRegisteredError'
    }
}

export function createRegistrationUseCase(
    deps: CreateRegistrationDependencies,
): CreateRegistrationUseCase {
    return async (input: CreateRegistrationReq): Promise<CreatedRegistrationRes> => {
        const email = input.email.trim().toLowerCase()

        if (await deps.users.existsByEmail(email)) {
            throw new EmailAlreadyRegisteredError()
        }

        const passwordHash = await deps.hashPassword(input.password)
        const token = deps.createToken()
        const expiresAt = new Date(Date.now() + deps.registrationTtlMs)

        const registration = await deps.registrations.create({
            email,
            passwordHash,
            startTokenHash: token.hash,
            expiresAt,
        })

        const telegramUrl = new URL(`https://t.me/${deps.botUsername}`)
        telegramUrl.searchParams.set('start', token.value)

        return {
            registrationId: registration.id,
            telegramUrl: telegramUrl.toString(),
            expiresAt: registration.expiresAt,
        }
    }
}
