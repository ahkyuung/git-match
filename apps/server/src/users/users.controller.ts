import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Put, Res } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { Response } from 'express'

import type { IAuthUser } from '../auth/auth.interface'
import { clearAuthCookies } from '../auth/authCookie.util'
import { CurrentUser } from '../auth/currentUser.decorator'
import type { IMeResponse, IRepoResponse } from '../common/contract.interface'
import type { Env } from '../config/env'
import { InterestsService } from '../interests/interests.service'
import { InterestsDto } from './interests.dto'
import { PinnedReposDto } from './pinnedRepos.dto'
import { ProfileInputDto } from './profileInput.dto'
import { UsersService } from './users.service'

@Controller('users/me')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly interestsService: InterestsService,
    private readonly config: ConfigService<Env, true>
  ) {}

  @Get()
  getMe(@CurrentUser() user: IAuthUser): Promise<IMeResponse> {
    return this.usersService.getMe(user.id)
  }

  @Put('profile')
  saveProfile(@CurrentUser() user: IAuthUser, @Body() body: ProfileInputDto): Promise<IMeResponse> {
    return this.usersService.saveProfile(user.id, body)
  }

  @Get('repos')
  getRepos(@CurrentUser() user: IAuthUser): Promise<IRepoResponse[]> {
    return this.usersService.getRepos(user.id)
  }

  @Put('pinned-repos')
  setPinnedRepos(@CurrentUser() user: IAuthUser, @Body() body: PinnedReposDto): Promise<IRepoResponse[]> {
    return this.usersService.setPinnedRepos(user.id, body.repoIds)
  }

  @Put('interests')
  replaceInterests(@CurrentUser() user: IAuthUser, @Body() body: InterestsDto): Promise<string[]> {
    return this.interestsService.replaceForUser(user.id, body.names)
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteAccount(@CurrentUser() user: IAuthUser, @Res({ passthrough: true }) response: Response): Promise<void> {
    await this.usersService.deleteAccount(user.id)
    clearAuthCookies(response, this.config.get('NODE_ENV', { infer: true }) === 'production')
  }
}
