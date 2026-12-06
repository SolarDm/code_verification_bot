import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
    createConfirmationCodeHasher,
    createConfirmationCodeVerifier,
} from '../../src/infrastructure/security.js'

describe('confirmation-code verification', () => {
    const secret = 'unit-test-secret-for-confirmation-codes'
    const hashCode = createConfirmationCodeHasher(secret)
    const verifyCode = createConfirmationCodeVerifier(secret)
    const registrationId = '00000000-0000-4000-8000-000000000001'
    const code = '001234'
    const digest = hashCode(registrationId, code)

    it('accepts a correct code, preserving leading zeros', () => {
        assert.equal(verifyCode(registrationId, code, digest), true)
        assert.equal(verifyCode(registrationId, '1234', digest), false)
    })

    it('rejects a wrong code, registration or secret', () => {
        assert.equal(verifyCode(registrationId, '999999', digest), false)
        assert.equal(verifyCode('another-registration', code, digest), false)
        assert.equal(
            createConfirmationCodeVerifier('another-secret')(registrationId, code, digest),
            false,
        )
    })

    it('rejects malformed stored hashes without throwing', () => {
        for (const invalid of ['', 'x'.repeat(64), digest.slice(1), `${digest}\n`, `${digest}ff`]) {
            assert.equal(verifyCode(registrationId, code, invalid), false)
        }
    })
})
