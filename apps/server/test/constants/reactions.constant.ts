import type { ArgumentMetadata } from '@nestjs/common'

import type { Match } from '../../src/database/entities/match.entity'
import { ReactionDto } from '../../src/reactions/reaction.dto'

export const ACTOR_ID = 7
export const TARGET_ID = 3
export const MATCH = { id: 50, userAId: TARGET_ID, userBId: ACTOR_ID } as Match
export const METADATA: ArgumentMetadata = { type: 'body', metatype: ReactionDto }
