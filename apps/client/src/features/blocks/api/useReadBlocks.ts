import { useQuery } from '@tanstack/react-query'

import { blockKeys } from './blockKeys'
import { getBlocks } from './blocksApi'

export const useReadBlocks = () => useQuery({ queryKey: blockKeys.list(), queryFn: getBlocks })
