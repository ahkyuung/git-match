import type { ISyncResponse } from '../common/contract.interface'

export const toSyncResponse = (lastSyncedAt: Date): ISyncResponse => ({ lastSyncedAt: lastSyncedAt.toISOString() })
