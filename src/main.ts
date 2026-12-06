import { getAppConfig } from './config.js'
import { createDb } from './infrastructure/db.js'
import { createHttpServer } from './infrastructure/http-server.js'
import {
    hashPassword,
    createStartToken,
    hashStartToken,
    generateConfirmationCode,
    createConfirmationCodeHasher,
    createConfirmationCodeVerifier,
} from './infrastructure/security.js'
import { createRegistrationRepository } from './repository/registration.js'
import { createUserRepository } from './repository/users.js'
import { createRegistrationUseCase } from './usecase/create-registration.js'
import {
    createTelegramBot,
    registerTelegramHandlers,
} from './infrastructure/tg-bot.js'
import { createTransactionRunner } from './infrastructure/transaction.js'
import {
    createIssueConfirmationCodeUseCase,
} from './usecase/issue-confirmation-code.js'
import { createConfirmRegistrationUseCase } from './usecase/confirm-registration.js'

const config = getAppConfig()

console.info('Initializing Telegram bot')

const bot = await createTelegramBot({
    token: config.botToken,
    username: config.botUsername,
    proxyUrl: config.botProxyUrl,
    initTimeoutMs: config.botInitTimeoutMs,
    apiTimeoutMs: config.botApiTimeoutMs,
})

console.info('Telegram bot initialized', { username: bot.botInfo.username })

const db = createDb(config.db)

const createRegistration = createRegistrationUseCase({
    registrations: createRegistrationRepository(db.pool),
    users: createUserRepository(db.pool),
    hashPassword,
    createToken: createStartToken,
    botUsername: config.botUsername,
    registrationTtlMs: config.registrationTtlMs,
})

const issueConfirmationCode = createIssueConfirmationCodeUseCase({
    runInTransaction: createTransactionRunner(db.pool),
    hashStartToken,
    generateCode: generateConfirmationCode,
    hashCode: createConfirmationCodeHasher(config.verificationSecret),
    now: () => new Date(),
    codeTtlMs: config.codeTtlMs,
    resendCooldownMs: config.codeResendCooldownMs,
    maxAttempts: config.codeMaxAttempts,
})

const confirmRegistration = createConfirmRegistrationUseCase({
    runInTransaction: createTransactionRunner(db.pool),
    verifyCode: createConfirmationCodeVerifier(config.verificationSecret),
    now: () => new Date(),
    maxAttempts: config.codeMaxAttempts,
})

const server = createHttpServer({
    checkDb: db.checkConnection,
    createRegistration,
    confirmRegistration,
})

registerTelegramHandlers(
    bot,
    issueConfirmationCode,
    server.log.child({ component: 'telegram' }),
)

db.pool.on('error', (err) => {
    server.log.error(err, 'Database error')
})

bot.catch((err) => {
    server.log.error({ message: err.message, updateId: err.ctx.update.update_id }, 'Telegram update failed')
})

let pollingTask: Promise<void> | undefined

server.addHook('onClose', async () => {
    try {
        await bot.stop()
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error'

        server.log.error({ message }, 'Failed to stop Telegram bot')
        process.exitCode = 1
    }

    try {
        await pollingTask
    } finally {
        await db.close()
    }
})

let stopping = false

async function shutdown() {
    if (stopping) {
        return
    }

    stopping = true
    setTimeout(() => {
        server.log.error('Shutdown timed out')
        process.exit(1)
    }, config.shutdownTimeoutMs).unref()

    try {
        await server.close()
    } catch (err) {
        server.log.error(err, 'Error while closing application')
        process.exitCode = 1
    }
}

process.once('SIGINT', () => {
    void shutdown()
})

process.once('SIGTERM', () => {
    void shutdown()
})

try {
    await server.listen({
        host: config.host,
        port: config.port,
    })

    if (!stopping) {
        pollingTask = bot.start({
            allowed_updates: ['message'],
            onStart: (info) => {
                server.log.info(
                    { username: info.username },
                    'Telegram bot started',
                )
            },
        }).catch((error: unknown) => {
            if (stopping) {
                return
            }

            const message = error instanceof Error ? error.message : 'Unknown error'

            server.log.error({ message }, 'Telegram polling failed')
            process.exitCode = 1

            void shutdown()
        })
    }
} catch (error) {
    server.log.error(error)
    process.exitCode = 1

    await shutdown()
}
