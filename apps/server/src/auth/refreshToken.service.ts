import { createHash, randomBytes } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { IsNull, Repository } from 'typeorm'

import { ApiException } from '../common/api.exception'
import { Clock } from '../common/clock'
import { MS_PER_SECOND } from '../common/time.constant'
import { RefreshToken } from '../database/entities/refreshToken.entity'
import { REFRESH_TOKEN_BYTES, REFRESH_TOKEN_REUSE_GRACE_MS, REFRESH_TOKEN_TTL_SECONDS } from './auth.constant'

export interface IRotatedRefreshToken {
  userId: number
  refreshToken: string
}

const hashToken = (rawToken: string): string => createHash('sha256').update(rawToken).digest('hex')

const createUnauthorizedError = (): ApiException => new ApiException('UNAUTHORIZED', '로그인이 필요합니다')

@Injectable()
export class RefreshTokenService {
  constructor(
    @InjectRepository(RefreshToken) private readonly refreshTokenRepository: Repository<RefreshToken>,
    private readonly clock: Clock
  ) {}

  async issue(userId: number): Promise<string> {
    const rawToken = randomBytes(REFRESH_TOKEN_BYTES).toString('base64url')
    await this.refreshTokenRepository.insert({
      userId,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(this.clock.now().getTime() + REFRESH_TOKEN_TTL_SECONDS * MS_PER_SECOND),
      revokedAt: null,
    })

    return rawToken
  }

  async rotate(rawToken: string): Promise<IRotatedRefreshToken> {
    const now = this.clock.now()
    const stored = await this.refreshTokenRepository.findOne({ where: { tokenHash: hashToken(rawToken) } })
    if (!stored) throw createUnauthorizedError()

    if (stored.revokedAt) {
      if (now.getTime() - stored.revokedAt.getTime() > REFRESH_TOKEN_REUSE_GRACE_MS) await this.revokeAllForUser(stored.userId)
      throw createUnauthorizedError()
    }
    if (stored.expiresAt.getTime() <= now.getTime()) throw createUnauthorizedError()

    // 같은 토큰으로 동시에 온 요청 중 하나만 새 토큰을 받도록, 아직 살아 있을 때만 폐기되는 조건부 UPDATE로 승자를 가림
    const revoked = await this.refreshTokenRepository.update({ id: stored.id, revokedAt: IsNull() }, { revokedAt: now })
    if (revoked.affected !== 1) throw createUnauthorizedError()

    return { userId: stored.userId, refreshToken: await this.issue(stored.userId) }
  }

  async revoke(rawToken: string): Promise<void> {
    await this.refreshTokenRepository.update({ tokenHash: hashToken(rawToken), revokedAt: IsNull() }, { revokedAt: this.clock.now() })
  }

  async revokeAllForUser(userId: number): Promise<void> {
    await this.refreshTokenRepository.update({ userId, revokedAt: IsNull() }, { revokedAt: this.clock.now() })
  }
}
