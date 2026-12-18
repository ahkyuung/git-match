import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { ApiException } from '../common/api.exception'
import { User } from '../database/entities/user.entity'
import type { IAuthenticatedRequest } from './auth.interface'

@Injectable()
export class ActiveUserGuard implements CanActivate {
  constructor(@InjectRepository(User) private readonly userRepository: Repository<User>) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // HTTP 요청에만 request.user가 있음. 소켓은 연결할 때 게이트웨이가 active 여부를 검사함
    if (context.getType() !== 'http') return true

    const request = context.switchToHttp().getRequest<IAuthenticatedRequest>()
    const user = await this.userRepository.findOne({ where: { id: request.user.id }, select: { id: true, status: true } })
    if (!user) throw new ApiException('UNAUTHORIZED', '로그인이 필요합니다')
    if (user.status !== 'active') throw new ApiException('ONBOARDING_REQUIRED', '프로필을 먼저 완성해 주세요')

    return true
  }
}
