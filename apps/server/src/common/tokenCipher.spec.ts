import type { ConfigService } from '@nestjs/config'

import { OTHER_TOKEN_ENCRYPTION_KEY } from '../../test/constants/common.constant'
import { TEST_ENV } from '../../test/testEnv.constant'
import type { Env } from '../config/env'
import { TokenCipher } from './tokenCipher'

const createConfig = (key: string) => ({ get: () => key }) as unknown as ConfigService<Env, true>

describe('TokenCipher', () => {
  it('암호화한 값을 복호화하면 원문이 나온다', () => {
    const cipher = new TokenCipher(createConfig(TEST_ENV.TOKEN_ENCRYPTION_KEY))

    const encrypted = cipher.encrypt('gho_토큰abc123')

    expect(encrypted).not.toContain('gho_')
    expect(cipher.decrypt(encrypted)).toBe('gho_토큰abc123')
  })

  it('같은 원문을 두 번 암호화하면 서로 다른 암호문이 나온다', () => {
    const cipher = new TokenCipher(createConfig(TEST_ENV.TOKEN_ENCRYPTION_KEY))

    expect(cipher.encrypt('same')).not.toBe(cipher.encrypt('same'))
  })

  it('암호문이 한 글자라도 바뀌면 복호화에서 던진다', () => {
    const cipher = new TokenCipher(createConfig(TEST_ENV.TOKEN_ENCRYPTION_KEY))
    const [iv, authTag, encrypted] = cipher.encrypt('gho_abc').split('.')
    const tampered = [iv, authTag, Buffer.from('zzzzzzz').toString('base64')].join('.')

    expect(encrypted).toBeDefined()
    expect(() => cipher.decrypt(tampered)).toThrow()
  })

  it('다른 키로는 복호화하지 못한다', () => {
    const encrypted = new TokenCipher(createConfig(TEST_ENV.TOKEN_ENCRYPTION_KEY)).encrypt('gho_abc')
    const other = new TokenCipher(createConfig(OTHER_TOKEN_ENCRYPTION_KEY))

    expect(() => other.decrypt(encrypted)).toThrow()
  })

  it('형식이 맞지 않는 값이면 던진다', () => {
    expect(() => new TokenCipher(createConfig(TEST_ENV.TOKEN_ENCRYPTION_KEY)).decrypt('not-a-payload')).toThrow('암호문 형식')
  })

  it('키가 32바이트가 아니면 만들 때 던진다', () => {
    expect(() => new TokenCipher(createConfig(Buffer.alloc(16).toString('base64')))).toThrow('32바이트')
  })
})
