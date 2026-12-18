import { Type } from 'class-transformer'
import { IsInt, IsOptional, Max, Min } from 'class-validator'

import { CARD_FEED_LIMIT_DEFAULT, CARD_FEED_LIMIT_MAX, CARD_FEED_LIMIT_MESSAGE, CARD_FEED_LIMIT_MIN } from './cards.constant'

export class CardFeedQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: CARD_FEED_LIMIT_MESSAGE })
  @Min(CARD_FEED_LIMIT_MIN, { message: CARD_FEED_LIMIT_MESSAGE })
  @Max(CARD_FEED_LIMIT_MAX, { message: CARD_FEED_LIMIT_MESSAGE })
  limit: number = CARD_FEED_LIMIT_DEFAULT
}
