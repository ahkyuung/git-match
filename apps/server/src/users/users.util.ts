import type { ILanguageResponse, IMeResponse, IProfileResponse, IRepoResponse } from '../common/contract.interface'
import type { GithubRepo } from '../database/entities/githubRepo.entity'
import type { Profile } from '../database/entities/profile.entity'
import type { User } from '../database/entities/user.entity'
import type { UserLanguage } from '../database/entities/userLanguage.entity'

export interface IMeSource {
  user: User
  isGithubLinked: boolean
  profile: Profile | null
  languages: UserLanguage[]
  pinnedRepos: GithubRepo[]
  interests: string[]
}

export const toProfileResponse = (profile: Profile): IProfileResponse => ({
  displayName: profile.displayName,
  gender: profile.gender,
  preferredGenders: profile.preferredGenders,
  birthYear: profile.birthYear,
  region: profile.region,
  bio: profile.bio,
  ageMin: profile.ageMin,
  ageMax: profile.ageMax,
  isSameRegionOnly: profile.isSameRegionOnly,
})

export const toRepoResponse = (repo: GithubRepo): IRepoResponse => ({
  id: repo.id,
  name: repo.name,
  description: repo.description,
  url: repo.url,
  primaryLanguage: repo.primaryLanguage,
  stars: repo.stars,
  isPinned: repo.isPinned,
})

const toLanguageResponse = (language: UserLanguage): ILanguageResponse => ({ name: language.name, percentage: Number(language.percentage) })

export const toMeResponse = (source: IMeSource): IMeResponse => ({
  id: source.user.id,
  githubLogin: source.user.githubLogin,
  avatarUrl: source.user.avatarUrl,
  status: source.user.status,
  lastSyncedAt: source.user.lastSyncedAt ? source.user.lastSyncedAt.toISOString() : null,
  isGithubLinked: source.isGithubLinked,
  profile: source.profile ? toProfileResponse(source.profile) : null,
  languages: source.languages.map(toLanguageResponse),
  pinnedRepos: source.pinnedRepos.map(toRepoResponse),
  interests: source.interests,
})
