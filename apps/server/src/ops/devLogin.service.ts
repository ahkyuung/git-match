import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { AccessTokenService } from '../auth/accessToken.service'
import type { IAuthTokens } from '../auth/authCookie.util'
import { RefreshTokenService } from '../auth/refreshToken.service'
import { ApiException } from '../common/api.exception'
import type { Env } from '../config/env'
import { User } from '../database/entities/user.entity'
import { DEV_LOGIN_NOT_FOUND_MESSAGE } from './ops.constant'

@Injectable()
export class DevLoginService {
  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    private readonly accessTokenService: AccessTokenService,
    private readonly refreshTokenService: RefreshTokenService,
    config: ConfigService<Env, true>
  ) {
    // 모듈 등록 조건이 뚫려도 운영에서는 기동 자체가 실패하도록 한 번 더 막음
    if (config.get('NODE_ENV', { infer: true }) === 'production') throw new Error('개발용 로그인은 운영에서 쓸 수 없습니다')
  }

  async loginAs(userId: number): Promise<IAuthTokens> {
    const user = await this.userRepository.findOne({ where: { id: userId }, select: { id: true } })
    if (!user) throw new ApiException('NOT_FOUND', DEV_LOGIN_NOT_FOUND_MESSAGE)

    const [accessToken, refreshToken] = await Promise.all([this.accessTokenService.sign(user.id), this.refreshTokenService.issue(user.id)])
    return { accessToken, refreshToken }
  }
}
