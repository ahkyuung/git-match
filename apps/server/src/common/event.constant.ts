export const MATCH_CREATED_EVENT = 'match.created'
export const MATCH_CLOSED_EVENT = 'match.closed'

export interface IMatchEvent {
  matchId: number
  userIds: [number, number]
}
