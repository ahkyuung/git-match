import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { GithubRepo } from '../database/entities/githubRepo.entity'
import { Profile } from '../database/entities/profile.entity'
import { User } from '../database/entities/user.entity'
import { UserLanguage } from '../database/entities/userLanguage.entity'
import { InterestsModule } from '../interests/interests.module'
import { MatchesModule } from '../matches/matches.module'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'

@Module({
  imports: [TypeOrmModule.forFeature([User, Profile, UserLanguage, GithubRepo]), InterestsModule, MatchesModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
