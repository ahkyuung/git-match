import { Module } from '@nestjs/common'

import { MatchesModule } from '../matches/matches.module'
import { ReactionsController } from './reactions.controller'
import { ReactionsService } from './reactions.service'

@Module({
  imports: [MatchesModule],
  controllers: [ReactionsController],
  providers: [ReactionsService],
})
export class ReactionsModule {}
