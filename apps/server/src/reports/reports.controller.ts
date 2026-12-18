import { Body, Controller, Post, UseGuards } from '@nestjs/common'

import { ActiveUserGuard } from '../auth/activeUser.guard'
import type { IAuthUser } from '../auth/auth.interface'
import { CurrentUser } from '../auth/currentUser.decorator'
import { ReportDto } from './report.dto'
import { ReportsService } from './reports.service'

@Controller('reports')
@UseGuards(ActiveUserGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  report(@CurrentUser() user: IAuthUser, @Body() dto: ReportDto): Promise<void> {
    return this.reportsService.report(user.id, dto.userId, dto.reason, dto.detail ?? '')
  }
}
