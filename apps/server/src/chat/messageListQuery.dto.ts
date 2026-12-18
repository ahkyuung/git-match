import { Type } from 'class-transformer'
import { IsInt, IsOptional, Max, Min } from 'class-validator'

import {
  MESSAGE_BEFORE_ID_MESSAGE,
  MESSAGE_LIST_LIMIT_DEFAULT,
  MESSAGE_LIST_LIMIT_MAX,
  MESSAGE_LIST_LIMIT_MESSAGE,
  MESSAGE_LIST_LIMIT_MIN,
} from './chat.constant'

export class MessageListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: MESSAGE_BEFORE_ID_MESSAGE })
  @Min(1, { message: MESSAGE_BEFORE_ID_MESSAGE })
  beforeId?: number

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: MESSAGE_LIST_LIMIT_MESSAGE })
  @Min(MESSAGE_LIST_LIMIT_MIN, { message: MESSAGE_LIST_LIMIT_MESSAGE })
  @Max(MESSAGE_LIST_LIMIT_MAX, { message: MESSAGE_LIST_LIMIT_MESSAGE })
  limit: number = MESSAGE_LIST_LIMIT_DEFAULT
}
