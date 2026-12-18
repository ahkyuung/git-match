import { IsInt, IsString, Min } from 'class-validator'

import { MESSAGE_CONTENT_TYPE_MESSAGE, MESSAGE_MATCH_ID_MESSAGE } from './chat.constant'

export class SendMessageDto {
  @IsString({ message: MESSAGE_CONTENT_TYPE_MESSAGE })
  content: string
}

export class SendMessageEventDto extends SendMessageDto {
  @IsInt({ message: MESSAGE_MATCH_ID_MESSAGE })
  @Min(1, { message: MESSAGE_MATCH_ID_MESSAGE })
  matchId: number
}
