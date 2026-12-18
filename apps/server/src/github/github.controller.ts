import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common'

import type { IAuthUser } from '../auth/auth.interface'
import { CurrentUser } from '../auth/currentUser.decorator'
import type { ISyncResponse } from '../common/contract.interface'
import { toSyncResponse } from './github.util'
import { GithubSyncService } from './githubSync.service'

@Controller('github')
export class GithubController {
  constructor(private readonly githubSyncService: GithubSyncService) {}

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  async sync(@CurrentUser() user: IAuthUser): Promise<ISyncResponse> {
    return toSyncResponse(await this.githubSyncService.syncManually(user.id))
  }
}
