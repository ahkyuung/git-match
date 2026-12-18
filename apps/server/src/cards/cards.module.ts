import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { Block } from '../database/entities/block.entity'
import { CardReaction } from '../database/entities/cardReaction.entity'
import { GithubRepo } from '../database/entities/githubRepo.entity'
import { Interest } from '../database/entities/interest.entity'
import { Profile } from '../database/entities/profile.entity'
import { User } from '../database/entities/user.entity'
import { UserInterest } from '../database/entities/userInterest.entity'
import { UserLanguage } from '../database/entities/userLanguage.entity'
import { CARD_FEED_CANDIDATE_MAX, CARD_FEED_CANDIDATE_MAX_TOKEN } from './cards.constant'
import { CardsController } from './cards.controller'
import { CardsService } from './cards.service'

@Module({
  imports: [TypeOrmModule.forFeature([User, Profile, UserLanguage, GithubRepo, UserInterest, Interest, CardReaction, Block])],
  controllers: [CardsController],
  providers: [CardsService, { provide: CARD_FEED_CANDIDATE_MAX_TOKEN, useValue: CARD_FEED_CANDIDATE_MAX }],
  exports: [CardsService],
})
export class CardsModule {}
