import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'

import { ApiException } from '../common/api.exception'
import { AccessTokenService } from './accessToken.service'
import { ACCESS_TOKEN_COOKIE, IS_PUBLIC_KEY } from './auth.constant'
import type { IAuthenticatedRequest } from './auth.interface'

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accessTokenService: AccessTokenService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // 전역 가드라 소켓 메시지에도 불림. 소켓은 연결할 때 게이트웨이가 쿠키를 검사하므로 여기서는 넘김
    if (context.getType() !== 'http') return true

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()])
    if (isPublic) return true

    const request = context.switchToHttp().getRequest<IAuthenticatedRequest>()
    const cookies: Record<string, string | undefined> = request.cookies ?? {}
    const user = await this.accessTokenService.verify(cookies[ACCESS_TOKEN_COOKIE])
    if (!user) throw new ApiException('UNAUTHORIZED', '로그인이 필요합니다')

    request.user = user
    return true
  }
}
