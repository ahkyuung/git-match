export class GithubUnauthorizedError extends Error {
  override readonly name = 'GithubUnauthorizedError'
}

export class GithubUnavailableError extends Error {
  override readonly name = 'GithubUnavailableError'
}
