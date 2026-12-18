import { Controller, Get, HttpCode, HttpStatus, Logger, Post, Query, Req, Res } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { CookieOptions, Request, Response } from 'express'

import { ApiException } from '../common/api.exception'
import { MS_PER_SECOND } from '../common/time.constant'
import type { Env } from '../config/env'
import { LOGIN_PATH, OAUTH_STATE_COOKIE, OAUTH_STATE_COOKIE_PATH, OAUTH_STATE_TTL_SECONDS, REFRESH_TOKEN_COOKIE } from './auth.constant'
import { AuthService, type ILoginResult } from './auth.service'
import { clearAuthCookies, setAuthCookies } from './authCookie.util'
import { GithubOauthClient } from './githubOauth.client'
import { createOauthState, isSameOauthState } from './oauthState.util'
import { Public } from './public.decorator'

type TOauthLoginError = 'oauth_denied' | 'oauth_state' | 'oauth_failed'

// 쿠키 파서는 j:로 시작하는 값을 객체로 바꾸므로 문자열일 때만 받음
const readCookie = (request: Request, name: string): string | undefined => {
  const cookies: Record<string, unknown> = request.cookies ?? {}
  const value = cookies[name]
  return typeof value === 'string' ? value : undefined
}

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name)
  private readonly isSecure: boolean
  private readonly webOrigin: string

  constructor(
    private readonly authService: AuthService,
    private readonly githubOauthClient: GithubOauthClient,
    config: ConfigService<Env, true>
  ) {
    this.isSecure = config.get('NODE_ENV', { infer: true }) === 'production'
    this.webOrigin = config.get('WEB_ORIGIN', { infer: true })
  }

  @Public()
  @Get('github')
  startGithubLogin(@Res() response: Response): void {
    const state = createOauthState()
    response.cookie(OAUTH_STATE_COOKIE, state, { ...this.stateCookieOptions(), maxAge: OAUTH_STATE_TTL_SECONDS * MS_PER_SECOND })
    response.redirect(HttpStatus.FOUND, this.githubOauthClient.buildAuthorizeUrl(state))
  }

  // GitHub가 붙이는 쿼리는 우리가 정할 수 없고 실패해도 JSON 오류가 아니라 웹으로 돌려보내야 해서, DTO 검증 대신 직접 좁힘
  @Public()
  @Get('github/callback')
  async finishGithubLogin(@Query() query: Record<string, unknown>, @Req() request: Request, @Res() response: Response): Promise<void> {
    const expectedState = readCookie(request, OAUTH_STATE_COOKIE)
    response.clearCookie(OAUTH_STATE_COOKIE, this.stateCookieOptions())

    if (!isSameOauthState(expectedState, query.state)) return this.redirectToLogin(response, 'oauth_state')
    if (query.error === 'access_denied') return this.redirectToLogin(response, 'oauth_denied')
    if (typeof query.code !== 'string' || query.code === '') return this.redirectToLogin(response, 'oauth_failed')

    let result: ILoginResult
    try {
      result = await this.authService.loginWithGithub(query.code)
    } catch (error) {
      this.logLoginFailure(error)
      return this.redirectToLogin(response, 'oauth_failed')
    }

    setAuthCookies(response, result, this.isSecure)
    response.redirect(HttpStatus.FOUND, this.webOrigin)
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.NO_CONTENT)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<void> {
    const tokens = await this.authService.refresh(readCookie(request, REFRESH_TOKEN_COOKIE))
    setAuthCookies(response, tokens, this.isSecure)
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<void> {
    await this.authService.logout(readCookie(request, REFRESH_TOKEN_COOKIE))
    clearAuthCookies(response, this.isSecure)
  }

  private stateCookieOptions(): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: this.isSecure, path: OAUTH_STATE_COOKIE_PATH }
  }

  private redirectToLogin(response: Response, error: TOauthLoginError): void {
    const url = new URL(LOGIN_PATH, this.webOrigin)
    url.searchParams.set('error', error)
    response.redirect(HttpStatus.FOUND, url.toString())
  }

  private logLoginFailure(error: unknown): void {
    if (error instanceof ApiException) {
      this.logger.warn(`GitHub 로그인 실패: ${error.code}`)
      return
    }
    this.logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error))
  }
}
