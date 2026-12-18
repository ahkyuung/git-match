import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { ApiException } from '../common/api.exception'
import type { Env } from '../config/env'
import {
  GITHUB_OAUTH_AUTHORIZE_URL,
  GITHUB_OAUTH_REQUEST_TIMEOUT_MS,
  GITHUB_OAUTH_SCOPE,
  GITHUB_OAUTH_TOKEN_URL,
  GITHUB_OAUTH_USER_URL,
} from './auth.constant'
import type { IGithubUser } from './githubOauth.interface'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

const createUnavailableError = (): ApiException => new ApiException('GITHUB_UNAVAILABLE', 'GitHub에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요')
const createRejectedError = (): ApiException => new ApiException('UNAUTHORIZED', 'GitHub 인증에 실패했습니다')

@Injectable()
export class GithubOauthClient {
  constructor(private readonly config: ConfigService<Env, true>) {}

  buildAuthorizeUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.config.get('GITHUB_CLIENT_ID', { infer: true }),
      redirect_uri: this.config.get('GITHUB_CALLBACK_URL', { infer: true }),
      scope: GITHUB_OAUTH_SCOPE,
      state,
    })
    return `${GITHUB_OAUTH_AUTHORIZE_URL}?${params.toString()}`
  }

  async exchangeCode(code: string): Promise<string> {
    const body = await this.requestJson(GITHUB_OAUTH_TOKEN_URL, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      // 문자열이 아닌 URLSearchParams로 넘겨야 fetch가 폼 Content-Type을 붙임
      body: new URLSearchParams({
        client_id: this.config.get('GITHUB_CLIENT_ID', { infer: true }),
        client_secret: this.config.get('GITHUB_CLIENT_SECRET', { infer: true }),
        code,
        redirect_uri: this.config.get('GITHUB_CALLBACK_URL', { infer: true }),
      }),
    })
    if (!isRecord(body)) throw createUnavailableError()
    // 잘못됐거나 이미 쓴 코드에도 GitHub는 200과 error 본문을 줌
    if (typeof body.error === 'string') throw createRejectedError()
    if (typeof body.access_token !== 'string' || body.access_token === '') throw createUnavailableError()

    return body.access_token
  }

  async fetchUser(accessToken: string): Promise<IGithubUser> {
    const body = await this.requestJson(GITHUB_OAUTH_USER_URL, {
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${accessToken}` },
    })
    if (!isRecord(body) || typeof body.id !== 'number' || typeof body.login !== 'string' || typeof body.avatar_url !== 'string') {
      throw createUnavailableError()
    }

    return { id: String(body.id), login: body.login, avatarUrl: body.avatar_url }
  }

  private async requestJson(url: string, init: RequestInit): Promise<unknown> {
    let response: Response
    try {
      response = await fetch(url, { ...init, signal: AbortSignal.timeout(GITHUB_OAUTH_REQUEST_TIMEOUT_MS) })
    } catch {
      throw createUnavailableError()
    }
    if (response.status === 401) throw createRejectedError()
    if (!response.ok) throw createUnavailableError()

    try {
      return await response.json()
    } catch {
      throw createUnavailableError()
    }
  }
}
