import type { TGender, TRegion, TUserStatus } from './domain.constant'

export interface IProfileInput {
  displayName: string
  gender: TGender
  preferredGenders: TGender[]
  birthYear: number
  region: TRegion
  bio: string
  ageMin: number
  ageMax: number
  isSameRegionOnly: boolean
}

export interface IProfileResponse extends IProfileInput {}

export interface ILanguageResponse {
  name: string
  /** 0~100 */
  percentage: number
}

export interface IRepoResponse {
  id: number
  name: string
  description: string | null
  url: string
  primaryLanguage: string | null
  stars: number
  isPinned: boolean
}

export interface IMeResponse {
  id: number
  githubLogin: string
  avatarUrl: string
  status: TUserStatus
  lastSyncedAt: string | null
  isGithubLinked: boolean
  profile: IProfileResponse | null
  languages: ILanguageResponse[]
  pinnedRepos: IRepoResponse[]
  interests: string[]
}

export interface ISyncResponse {
  lastSyncedAt: string
}

export interface ICardRepoResponse {
  name: string
  description: string | null
  primaryLanguage: string | null
  stars: number
}

export interface ICardResponse {
  userId: number
  displayName: string
  avatarUrl: string
  age: number
  region: TRegion
  bio: string
  languages: ILanguageResponse[]
  pinnedRepos: ICardRepoResponse[]
  interests: string[]
  commonLanguages: string[]
  commonInterests: string[]
}

export interface IReactionResponse {
  isMatched: boolean
  matchId: number | null
}

export interface IMessageResponse {
  id: number
  matchId: number
  senderId: number
  content: string
  createdAt: string
  readAt: string | null
}

export interface IMatchPartnerResponse {
  userId: number
  displayName: string
  avatarUrl: string
  githubLogin: string
}

export interface IMatchSummaryResponse {
  id: number
  partner: IMatchPartnerResponse
  lastMessage: IMessageResponse | null
  unreadCount: number
  createdAt: string
}

export interface IMatchDetailResponse {
  id: number
  partner: IMatchPartnerResponse
  card: ICardResponse
  pinnedRepos: IRepoResponse[]
  createdAt: string
}

export interface IBlockResponse {
  userId: number
  displayName: string
  createdAt: string
}
