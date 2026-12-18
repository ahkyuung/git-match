import { IsIn } from 'class-validator'

import { REACTION_TYPES, type TReactionType } from '../common/domain.constant'

export class ReactionDto {
  @IsIn(REACTION_TYPES, { message: '반응은 like 또는 pass 중 하나여야 합니다' })
  type: TReactionType
}
