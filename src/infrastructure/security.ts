import { argon2id, hash } from 'argon2'
import {
    createHash,
    createHmac,
    randomBytes,
    randomInt,
    timingSafeEqual,
} from 'node:crypto'

export function hashPassword(pass: string): Promise<string> {
    return hash(
        pass, {
            type: argon2id,
        }
    )
}

export function hashStartToken(token: string): string {
    return createHash('sha256').update(token).digest('hex')
}

export function createStartToken(): { value: string; hash: string } {
   const value = randomBytes(32).toString('base64url')
   
   return {
        value,
        hash: hashStartToken(value),
   }
}

export function generateConfirmationCode(): string {
    return randomInt(0, 1000000).toString().padStart(6, '0')
}

export function createConfirmationCodeHasher(
    secret: string,
): (registrationId: string, code: string) => string {
    return (registrationId, code) => {
        return createHmac('sha256', secret)
            .update(`${registrationId}:${code}`)
            .digest('hex')
    }
}

export function createConfirmationCodeVerifier(
    secret: string,
): (registrationId: string, code: string, expectedHash: string) => boolean {
    const hashCode = createConfirmationCodeHasher(secret)

    return (registrationId, code, expectedHash) => {
        if (expectedHash.length !== 64 || !/^[a-f0-9]{64}$/i.test(expectedHash)) {
            return false
        }

        const actual = Buffer.from(hashCode(registrationId, code), 'hex')
        const expected = Buffer.from(expectedHash, 'hex')

        return timingSafeEqual(actual, expected)
    }
}
