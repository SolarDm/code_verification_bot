type DbConnectionConfig = {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
}

type DbConfig = DbConnectionConfig & {
    connectionTimeoutMillis: number;
    query_timeout: number;
}

export type AppConfig = {
    host: string;
    port: number;
    db: DbConfig;
    botUsername: string;
    registrationTtlMs: number;
    botToken: string;
    botProxyUrl: string | undefined;
    botInitTimeoutMs: number;
    botApiTimeoutMs: number;
    shutdownTimeoutMs: number;
    verificationSecret: string;
    codeTtlMs: number;
    codeResendCooldownMs: number;
    codeMaxAttempts: number;
}

export type MigrationConfig = {
    db: DbConnectionConfig & {
        connectionTimeoutMillis: number;
    };
}

function getPort(env_name: string, default_port: number): number {
    const port = Number(process.env[env_name] ?? default_port)

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error(`${env_name} should be integer between 1 and 65535`)
    }

    return port
}

function getPositiveInteger(
    env_name: string,
    default_value: number,
): number {
    const value = Number(process.env[env_name] ?? default_value)

    if (!Number.isSafeInteger(value) || value <= 0) {
        throw new Error(`${env_name} must be a positive integer`)
    }

    return value
}

function getDurationMs(
    env_name: string,
    default_value: number,
): number {
    return getPositiveInteger(env_name, default_value)
}

function getDbConnectionConfig(): DbConnectionConfig {
    return {
        host: process.env.POSTGRES_HOST ?? '127.0.0.1',
        port: getPort('POSTGRES_PORT', 5434),
        user: process.env.POSTGRES_USER ?? 'app',
        password: process.env.POSTGRES_PASSWORD ?? 'local_dev_password',
        database: process.env.POSTGRES_DB ?? 'tg_bot',
    }
}

function getBotUsername(): string {
    const username = (process.env.BOT_USERNAME ?? 'DkVerificationBot')
        .trim()
        .replace(/^@/, '')

    if (!username) {
        throw new Error('BOT_USERNAME is required for registration API')
    }

    return username
}

function getBotToken(): string {
    const token = process.env.BOT_TOKEN?.trim()

    if (!token) {
        throw new Error('BOT_TOKEN is required to run Telegram bot')
    }

    return token
}

function getBotProxyUrl(): string | undefined {
    const value = process.env.BOT_PROXY_URL?.trim()

    if (!value) {
        return undefined
    }

    let url: URL

    try {
        url = new URL(value)
    } catch {
        throw new Error('BOT_PROXY_URL must be an HTTP(S) proxy URL')
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new Error('BOT_PROXY_URL must be an HTTP(S) proxy URL')
    }

    return url.toString()
}

function getVerificationSecret(): string {
    const secret = process.env.VERIFICATION_SECRET?.trim()

    if (!secret || secret.length < 32) {
        throw new Error(
            'VERIFICATION_SECRET must contain at least 32 characters',
        )
    }

    return secret
}

export function getAppConfig(): AppConfig {
    return {
        host: process.env.HOST ?? '0.0.0.0',
        port: getPort('PORT', 3000),
        db: {
            ...getDbConnectionConfig(),
            connectionTimeoutMillis: getDurationMs('POSTGRES_CONNECTION_TIMEOUT_MS', 2000),
            query_timeout: getDurationMs('POSTGRES_QUERY_TIMEOUT_MS', 2000),
        },
        botUsername: getBotUsername(),
        registrationTtlMs: getDurationMs('REGISTRATION_TTL_MS', 10 * 60 * 1000),
        botToken: getBotToken(),
        botProxyUrl: getBotProxyUrl(),
        botInitTimeoutMs: getDurationMs('BOT_INIT_TIMEOUT_MS', 15000),
        botApiTimeoutMs: getDurationMs('BOT_API_TIMEOUT_MS', 40000),
        shutdownTimeoutMs: getDurationMs('SHUTDOWN_TIMEOUT_MS', 10000),
        verificationSecret: getVerificationSecret(),
        codeTtlMs: getDurationMs('CODE_TTL_MS', 300000),
        codeResendCooldownMs: getDurationMs('CODE_RESEND_COOLDOWN_MS', 60000),
        codeMaxAttempts: getPositiveInteger('CODE_MAX_ATTEMPTS', 5),
    }
}

export function getMigrationConfig(): MigrationConfig {
    return {
        db: {
            ...getDbConnectionConfig(),
            connectionTimeoutMillis: getDurationMs('MIGRATION_CONNECTION_TIMEOUT_MS', 5000),
        },
    }
}
