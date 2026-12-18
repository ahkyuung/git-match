import { IsInt, Min } from 'class-validator'

import { BLOCK_USER_ID_MESSAGE } from './blocks.constant'

export class BlockDto {
  @IsInt({ message: BLOCK_USER_ID_MESSAGE })
  @Min(1, { message: BLOCK_USER_ID_MESSAGE })
  userId: number
}
