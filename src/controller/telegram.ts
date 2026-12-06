import type { CommandContext, Context } from 'grammy'
import {
    CodeIssueError,
    type CodeIssueErrorCode,
    type IssueConfirmationCodeUseCase,
} from '../usecase/issue-confirmation-code.js'

const errorMessages: Record<CodeIssueErrorCode, string> = {
    INVALID_LINK: 'Invalid registration link.',
    COMPLETED: 'This registration is already confirmed.',
    EXPIRED: 'The link has expired. Create a new request on the website.',
    TELEGRAM_MISMATCH: 'This link is linked to another Telegram account.',
    ALREADY_REGISTERED: 'This email or Telegram account is already registered.',
    ATTEMPTS_EXHAUSTED: 'Too many incorrect attempts. Create a new request.',
    RESEND_TOO_SOON: 'Please wait before requesting another code.',
}

function formatValidity(remainingMs: number): string {
    const totalSeconds = Math.ceil(remainingMs / 1000)
    const minutes = Math.floor(totalSeconds / 60)
    const seconds = totalSeconds % 60

    if (minutes === 0) {
        return `${seconds} sec`
    }

    return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} sec`
}

export function createStartController(
    issueConfirmationCode: IssueConfirmationCodeUseCase,
) {
    return async (
        ctx: CommandContext<Context>,
    ): Promise<void> => {
        const chat = ctx.chat
        const user = ctx.from

        if (chat?.type !== 'private' || !user) {
            return
        }

        const token = ctx.match.trim()

        if (!token) {
            await ctx.reply(
                'Open the bot using the link from the registration page.',
            )

            return
        }

        try {
            const result = await issueConfirmationCode({
                token,
                telegramUserId: String(user.id),
                telegramChatId: String(chat.id),
            })

            const remainingMs = result.expiresAt.getTime() - Date.now()

            if (remainingMs <= 0) {
                await ctx.reply('The code has expired. Request a new code.')
                return
            }

            await ctx.reply(
                `Your confirmation code: <code>${result.code}</code>\n` +
                `Valid for: ${formatValidity(remainingMs)}`,
                {
                    parse_mode: 'HTML',
                },
            )
        } catch (error) {
            if (!(error instanceof CodeIssueError)) {
                throw error
            }

            if (
                error.code === 'RESEND_TOO_SOON' &&
                error.retryAfterMs !== undefined
            ) {
                const seconds = Math.max(
                    1,
                    Math.ceil(error.retryAfterMs / 1000),
                )

                await ctx.reply(`Request a new code in ${seconds} seconds.`)

                return
            }

            await ctx.reply(errorMessages[error.code])
        }
    }
}
