import type { RegistrationRepository } from '../repository/registration.js'
import type { UserRepository } from '../repository/users.js'

export type TransactionRepositories = {
    registrations: RegistrationRepository;
    users: UserRepository;
}

export type RunInTransaction = <T>(
    action: (repos: TransactionRepositories) => Promise<T>,
) => Promise<T>
