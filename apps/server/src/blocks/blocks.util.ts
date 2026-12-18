import type { IBlockResponse } from '../common/contract.interface'
import type { Block } from '../database/entities/block.entity'

export const toBlockResponse = (block: Block, displayName: string): IBlockResponse => ({
  userId: block.blockedId,
  displayName,
  createdAt: block.createdAt.toISOString(),
})
