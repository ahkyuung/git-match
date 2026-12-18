import { MS_PER_MINUTE } from '../common/time.constant'

export const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql'
export const GITHUB_REQUEST_TIMEOUT_MS = 10_000
export const GITHUB_UNAUTHORIZED_STATUS = 401

export const MANUAL_SYNC_INTERVAL_MS = 10 * MS_PER_MINUTE

// 엔티티의 컬럼 길이와 함께 고쳐야 하는 사본
export const REPO_NAME_MAX = 100
export const REPO_DESCRIPTION_MAX = 400
export const LANGUAGE_NAME_MAX = 50

export const PERCENTAGE_FRACTION_DIGITS = 2
export const PERCENT = 100
export const PERCENTAGE_DECIMAL_SCALE = 100

export const LOGIN_REQUIRED_MESSAGE = '로그인이 필요합니다'
export const REAUTH_REQUIRED_MESSAGE = 'GitHub 연결이 끊어졌습니다. 다시 로그인해 주세요'
export const GITHUB_UNAVAILABLE_MESSAGE = 'GitHub에서 정보를 가져오지 못했습니다. 잠시 후 다시 시도해 주세요'
export const MANUAL_SYNC_LIMITED_MESSAGE = 'GitHub 정보는 10분에 한 번만 다시 불러올 수 있습니다'

export const OWNED_PUBLIC_REPOS_QUERY = `
  query {
    viewer {
      repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false, orderBy: { field: PUSHED_AT, direction: DESC }) {
        nodes {
          databaseId
          name
          description
          url
          stargazerCount
          pushedAt
          primaryLanguage { name }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node { name }
            }
          }
        }
      }
    }
  }
`
