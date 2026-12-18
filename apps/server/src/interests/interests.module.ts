import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { Interest } from '../database/entities/interest.entity'
import { UserInterest } from '../database/entities/userInterest.entity'
import { InterestsController } from './interests.controller'
import { InterestsService } from './interests.service'

@Module({
  imports: [TypeOrmModule.forFeature([Interest, UserInterest])],
  controllers: [InterestsController],
  providers: [InterestsService],
  exports: [InterestsService],
})
export class InterestsModule {}
