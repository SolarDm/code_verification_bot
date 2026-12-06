import { Bot } from 'grammy'
import { AbortController } from 'abort-controller'
import { HttpsProxyAgent } from 'https-proxy-agent'
import { createStartController } from '../controller/telegram.js'
import type {
    IssueConfirmationCodeUseCase,
} from '../usecase/issue-confirmation-code.js'

type TelegramBotConfig = {
    token: string;
    username: string;
    proxyUrl?: string;
    initTimeoutMs: number;
    apiTimeoutMs: number;
}

type Logger = {
    info(fields: Record<string, unknown>, message: string): void;
}

export async function createTelegramBot(
    config: TelegramBotConfig,
): Promise<Bot> {
    const bot = new Bot(config.token, {
        client: {
            timeoutSeconds: config.apiTimeoutMs / 1000,
            baseFetchConfig: {
                agent: config.proxyUrl
                    ? new HttpsProxyAgent(config.proxyUrl)
                    : undefined,
            },
        },
    })

    const initController = new AbortController()
    const initTimeout = setTimeout(() => initController.abort(), config.initTimeoutMs)

    try {
        await bot.init(initController.signal)
    } catch (error) {
        if (initController.signal.aborted) {
            throw new Error(`Telegram initialization timed out after ${config.initTimeoutMs} ms`)
        }

        const message = error instanceof Error
            ? error.message
            : 'Unknown error'

        throw new Error(`Failed to initialize Telegram bot: ${message}`)
    } finally {
        clearTimeout(initTimeout)
    }

    const username = bot.botInfo.username

    if (!username) {
        throw new Error('Telegram bot has no username')
    }

    if (username.toLowerCase() !== config.username.toLowerCase()) {
        throw new Error('BOT_TOKEN does not match BOT_USERNAME')
    }

    return bot
}

export function registerTelegramHandlers(
    bot: Bot,
    issueConfirmationCode: IssueConfirmationCodeUseCase,
    logger: Logger,
): void {
    const handleStart = createStartController(issueConfirmationCode)

    bot.command('start', async (ctx) => {
        await handleStart(ctx)

        logger.info(
            {
                updateId: ctx.update.update_id,
                chatType: ctx.chat?.type,
            },
            'Telegram /start handled',
        )
    })
}
