import { calculateAge } from '../common/age.util'
import type { ICardRepoResponse, ICardResponse, ILanguageResponse } from '../common/contract.interface'
import type { GithubRepo } from '../database/entities/githubRepo.entity'
import type { Profile } from '../database/entities/profile.entity'
import type { UserLanguage } from '../database/entities/userLanguage.entity'
import { intersectNames } from './cardScore.util'
import { PINNED_ORDER_LAST } from './cards.constant'

export interface ICardSource {
  profile: Pick<Profile, 'userId' | 'displayName' | 'birthYear' | 'region' | 'bio'>
  avatarUrl: string
  languages: UserLanguage[]
  pinnedRepos: GithubRepo[]
  interests: string[]
  viewerLanguages: string[]
  viewerInterests: string[]
  now: Date
}

const toLanguageResponses = (languages: UserLanguage[]): ILanguageResponse[] =>
  languages
    .map(language => ({ name: language.name, percentage: Number(language.percentage) }))
    .toSorted((left, right) => right.percentage - left.percentage || (left.name < right.name ? -1 : 1))

const toCardRepoResponses = (repos: GithubRepo[]): ICardRepoResponse[] =>
  repos
    .toSorted((left, right) => (left.pinnedOrder ?? PINNED_ORDER_LAST) - (right.pinnedOrder ?? PINNED_ORDER_LAST) || left.id - right.id)
    .map(repo => ({ name: repo.name, description: repo.description, primaryLanguage: repo.primaryLanguage, stars: repo.stars }))

export const toCardResponse = (source: ICardSource): ICardResponse => ({
  userId: source.profile.userId,
  displayName: source.profile.displayName,
  avatarUrl: source.avatarUrl,
  age: calculateAge(source.profile.birthYear, source.now),
  region: source.profile.region,
  bio: source.profile.bio,
  languages: toLanguageResponses(source.languages),
  pinnedRepos: toCardRepoResponses(source.pinnedRepos),
  interests: source.interests.toSorted(),
  commonLanguages: intersectNames(
    source.viewerLanguages,
    source.languages.map(language => language.name)
  ),
  commonInterests: intersectNames(source.viewerInterests, source.interests),
})
