import { type ExecutionContext, Injectable } from '@nestjs/common'
import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler'

import { ApiException } from '../common/api.exception'
import { RATE_LIMITED_MESSAGE } from './ops.constant'

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  // 소켓 게이트웨이 같은 HTTP가 아닌 컨텍스트에는 요청 객체가 달라 제한을 걸지 않음
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true
    return super.canActivate(context)
  }

  // 경로별이 아니라 클라이언트별로 세도록 키에서 라우트 이름을 뺌
  protected override generateKey(_context: ExecutionContext, tracker: string, name: string): string {
    return `${name}:${tracker}`
  }

  protected override async throwThrottlingException(_context: ExecutionContext, _detail: ThrottlerLimitDetail): Promise<void> {
    throw new ApiException('RATE_LIMITED', RATE_LIMITED_MESSAGE)
  }
}
