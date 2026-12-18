import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { ApiException } from '../common/api.exception'
import { TokenCipher } from '../common/tokenCipher'
import { User } from '../database/entities/user.entity'
import { GithubSyncService } from '../github/githubSync.service'
import { AccessTokenService } from './accessToken.service'
import { LOGIN_SYNC_WAIT_MS } from './auth.constant'
import type { IAuthTokens } from './authCookie.util'
import { GithubOauthClient } from './githubOauth.client'
import type { IGithubUser } from './githubOauth.interface'
import { RefreshTokenService } from './refreshToken.service'

export interface ILoginResult extends IAuthTokens {
  userId: number
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)

  constructor(
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    private readonly githubOauthClient: GithubOauthClient,
    private readonly githubSyncService: GithubSyncService,
    private readonly tokenCipher: TokenCipher,
    private readonly accessTokenService: AccessTokenService,
    private readonly refreshTokenService: RefreshTokenService
  ) {}

  async loginWithGithub(code: string): Promise<ILoginResult> {
    const githubToken = await this.githubOauthClient.exchangeCode(code)
    const githubUser = await this.githubOauthClient.fetchUser(githubToken)
    const userId = await this.saveGithubUser(githubUser, githubToken)
    await this.waitForSync(userId)

    return { userId, ...(await this.issueTokens(userId)) }
  }

  async refresh(rawToken: string | undefined): Promise<IAuthTokens> {
    if (!rawToken) throw new ApiException('UNAUTHORIZED', '로그인이 필요합니다')

    const { userId, refreshToken } = await this.refreshTokenService.rotate(rawToken)
    return { accessToken: await this.accessTokenService.sign(userId), refreshToken }
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return

    await this.refreshTokenService.revoke(rawToken)
  }

  private async saveGithubUser(githubUser: IGithubUser, githubToken: string): Promise<number> {
    // 같은 계정의 첫 로그인이 동시에 와도 한 행만 생기도록 조회 후 저장 대신 upsert를 씀. status는 넣지 않아 기존 값이 유지됨
    await this.userRepository.upsert(
      {
        githubId: githubUser.id,
        githubLogin: githubUser.login,
        avatarUrl: githubUser.avatarUrl,
        githubTokenEncrypted: this.tokenCipher.encrypt(githubToken),
      },
      ['githubId']
    )
    const user = await this.userRepository.findOne({ where: { githubId: githubUser.id }, select: { id: true } })
    if (!user) throw new ApiException('INTERNAL', '로그인을 처리하지 못했습니다')

    return user.id
  }

  private async waitForSync(userId: number): Promise<void> {
    let timer: NodeJS.Timeout | undefined
    const limit = new Promise<boolean>(resolve => {
      timer = setTimeout(() => resolve(false), LOGIN_SYNC_WAIT_MS)
    })

    const isSettled = await Promise.race([this.trySync(userId).then(() => true), limit])
    clearTimeout(timer)
    if (!isSettled) this.logger.warn(`로그인 동기화가 ${LOGIN_SYNC_WAIT_MS}ms 안에 끝나지 않아 기다리지 않고 진행함 (userId=${userId})`)
  }

  // 기다리기를 멈춘 뒤에 끝나는 동기화의 실패도 여기서 받아야 처리되지 않은 거절이 남지 않음
  private async trySync(userId: number): Promise<void> {
    try {
      await this.githubSyncService.syncUser(userId)
    } catch (error) {
      this.logger.warn(`로그인 동기화 실패 (userId=${userId}): ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  private async issueTokens(userId: number): Promise<IAuthTokens> {
    const [accessToken, refreshToken] = await Promise.all([this.accessTokenService.sign(userId), this.refreshTokenService.issue(userId)])
    return { accessToken, refreshToken }
  }
}
