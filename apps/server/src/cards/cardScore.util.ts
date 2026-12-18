import type { TRegion } from '../common/domain.constant'
import { COMMON_INTEREST_SCORE, COMMON_LANGUAGE_SCORE, SAME_REGION_SCORE } from './cards.constant'

export interface IScoreInput {
  languages: string[]
  interests: string[]
  region: TRegion
}

export interface IScoreResult {
  score: number
  commonLanguages: string[]
  commonInterests: string[]
}

export interface IRankInput {
  userId: number
  score: number
  joinedAt: Date
}

export const intersectNames = (left: string[], right: string[]): string[] => {
  const rightNames = new Set(right)
  return [...new Set(left)].filter(name => rightNames.has(name)).toSorted()
}

export const scoreCandidate = (viewer: IScoreInput, candidate: IScoreInput): IScoreResult => {
  const commonLanguages = intersectNames(viewer.languages, candidate.languages)
  const commonInterests = intersectNames(viewer.interests, candidate.interests)
  const regionScore = viewer.region === candidate.region ? SAME_REGION_SCORE : 0
  const score = commonLanguages.length * COMMON_LANGUAGE_SCORE + commonInterests.length * COMMON_INTEREST_SCORE + regionScore

  return { score, commonLanguages, commonInterests }
}

export const rankCandidates = <T extends IRankInput>(candidates: T[]): T[] =>
  candidates.toSorted((left, right) => right.score - left.score || right.joinedAt.getTime() - left.joinedAt.getTime() || right.userId - left.userId)
