import type { ArgumentMetadata } from '@nestjs/common'

import { BlockDto } from '../../src/blocks/block.dto'

export const BLOCKER_ID = 7
export const BLOCKED_ID = 3
export const BLOCK_METADATA: ArgumentMetadata = { type: 'body', metatype: BlockDto }
export const RACE_PAIR_COUNT = 8
