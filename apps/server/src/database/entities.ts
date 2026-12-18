import { Block } from './entities/block.entity'
import { CardReaction } from './entities/cardReaction.entity'
import { GithubRepo } from './entities/githubRepo.entity'
import { Interest } from './entities/interest.entity'
import { Match } from './entities/match.entity'
import { Message } from './entities/message.entity'
import { Profile } from './entities/profile.entity'
import { RefreshToken } from './entities/refreshToken.entity'
import { Report } from './entities/report.entity'
import { User } from './entities/user.entity'
import { UserInterest } from './entities/userInterest.entity'
import { UserLanguage } from './entities/userLanguage.entity'

export const ENTITIES = [User, Profile, UserLanguage, GithubRepo, Interest, UserInterest, CardReaction, Match, Message, Block, Report, RefreshToken]
