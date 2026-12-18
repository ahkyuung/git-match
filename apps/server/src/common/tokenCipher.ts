import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import type { Env } from '../config/env'
import { TOKEN_CIPHER_ALGORITHM, TOKEN_CIPHER_IV_BYTES, TOKEN_CIPHER_KEY_BYTES, TOKEN_CIPHER_SEPARATOR } from './tokenCipher.constant'

@Injectable()
export class TokenCipher {
  private readonly key: Buffer

  constructor(config: ConfigService<Env, true>) {
    this.key = Buffer.from(config.get('TOKEN_ENCRYPTION_KEY', { infer: true }), 'base64')
    if (this.key.length !== TOKEN_CIPHER_KEY_BYTES) throw new Error('TOKEN_ENCRYPTION_KEY는 base64로 인코딩한 32바이트여야 합니다')
  }

  encrypt(plain: string): string {
    const iv = randomBytes(TOKEN_CIPHER_IV_BYTES)
    const cipher = createCipheriv(TOKEN_CIPHER_ALGORITHM, this.key, iv)
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
    return [iv, cipher.getAuthTag(), encrypted].map(part => part.toString('base64')).join(TOKEN_CIPHER_SEPARATOR)
  }

  decrypt(payload: string): string {
    const [iv, authTag, encrypted] = payload.split(TOKEN_CIPHER_SEPARATOR).map(part => Buffer.from(part, 'base64'))
    if (!iv || !authTag || !encrypted) throw new Error('암호문 형식이 올바르지 않습니다')

    const decipher = createDecipheriv(TOKEN_CIPHER_ALGORITHM, this.key, iv)
    decipher.setAuthTag(authTag)
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
  }
}
