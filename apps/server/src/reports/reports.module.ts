import { Module } from '@nestjs/common'

import { BlocksModule } from '../blocks/blocks.module'
import { ReportsController } from './reports.controller'
import { ReportsService } from './reports.service'

@Module({
  imports: [BlocksModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
