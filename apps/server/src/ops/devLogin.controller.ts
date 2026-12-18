import { Controller, HttpCode, HttpStatus, Param, ParseIntPipe, Post, Res } from '@nestjs/common'
import type { Response } from 'express'

import { setAuthCookies } from '../auth/authCookie.util'
import { Public } from '../auth/public.decorator'
import { DevLoginService } from './devLogin.service'

@Controller('dev')
export class DevLoginController {
  constructor(private readonly devLoginService: DevLoginService) {}

  @Public()
  @Post('login-as/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async loginAs(@Param('userId', ParseIntPipe) userId: number, @Res({ passthrough: true }) response: Response): Promise<void> {
    const tokens = await this.devLoginService.loginAs(userId)
    // 운영에서는 이 컨트롤러가 없으므로 secure 쿠키가 필요 없음
    setAuthCookies(response, tokens, false)
  }
}
