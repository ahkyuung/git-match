import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { CardsModule } from '../cards/cards.module'
import { GithubRepo } from '../database/entities/githubRepo.entity'
import { Match } from '../database/entities/match.entity'
import { Message } from '../database/entities/message.entity'
import { Profile } from '../database/entities/profile.entity'
import { MatchesController } from './matches.controller'
import { MatchesService } from './matches.service'

@Module({
  imports: [TypeOrmModule.forFeature([Match, Message, Profile, GithubRepo]), CardsModule],
  controllers: [MatchesController],
  providers: [MatchesService],
  exports: [MatchesService],
})
export class MatchesModule {}
