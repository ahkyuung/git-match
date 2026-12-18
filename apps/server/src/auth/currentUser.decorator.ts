import { createParamDecorator, type ExecutionContext } from '@nestjs/common'

import type { IAuthenticatedRequest, IAuthUser } from './auth.interface'

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): IAuthUser => context.switchToHttp().getRequest<IAuthenticatedRequest>().user
)
