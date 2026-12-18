import { GITHUB_GRAPHQL_URL, GITHUB_REQUEST_TIMEOUT_MS } from './github.constant'
import { GithubUnauthorizedError, GithubUnavailableError } from './github.error'
import { GithubApiClient } from './githubApi.client'

const createNode = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  databaseId: 1296269,
  name: 'hello-world',
  description: '첫 레포',
  url: 'https://github.com/octocat/hello-world',
  stargazerCount: 42,
  pushedAt: '2026-09-17T09:30:00Z',
  primaryLanguage: { name: 'TypeScript' },
  languages: {
    edges: [
      { size: 9000, node: { name: 'TypeScript' } },
      { size: 1000, node: { name: 'CSS' } },
    ],
  },
  ...overrides,
})

const createBody = (nodes: unknown[]): unknown => ({ data: { viewer: { repositories: { nodes } } } })

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('GithubApiClient', () => {
  const client = new GithubApiClient()
  let fetchSpy: jest.SpiedFunction<typeof fetch>

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, 'fetch')
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe('요청', () => {
    it('토큰을 Bearer로 실어 GraphQL 주소에 POST 한 번을 보낸다', async () => {
      fetchSpy.mockResolvedValue(jsonResponse(createBody([])))

      await client.fetchOwnedPublicRepos('gho_token')

      expect(fetchSpy).toHaveBeenCalledTimes(1)
      const [url, init] = fetchSpy.mock.calls[0]!
      expect(url).toBe(GITHUB_GRAPHQL_URL)
      expect(init?.method).toBe('POST')
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer gho_token')
    })

    it('본인 소유·공개·포크 제외·최근 push 순 100개와 레포별 언어 바이트를 묻는다', async () => {
      fetchSpy.mockResolvedValue(jsonResponse(createBody([])))

      await client.fetchOwnedPublicRepos('gho_token')

      const { query } = JSON.parse(String(fetchSpy.mock.calls[0]![1]?.body)) as { query: string }
      expect(query).toContain('first: 100')
      expect(query).toContain('ownerAffiliations: OWNER')
      expect(query).toContain('privacy: PUBLIC')
      expect(query).toContain('isFork: false')
      expect(query).toContain('orderBy: { field: PUSHED_AT, direction: DESC }')
      expect(query).toContain('languages(first: 10, orderBy: { field: SIZE, direction: DESC })')
    })

    it('정해진 시간이 지나면 끊기도록 제한 시간 신호를 함께 보낸다', async () => {
      const timeoutSpy = jest.spyOn(AbortSignal, 'timeout')
      fetchSpy.mockResolvedValue(jsonResponse(createBody([])))

      await client.fetchOwnedPublicRepos('gho_token')

      expect(timeoutSpy).toHaveBeenCalledWith(GITHUB_REQUEST_TIMEOUT_MS)
      expect(fetchSpy.mock.calls[0]![1]?.signal).toBe(timeoutSpy.mock.results[0]!.value)
    })
  })

  describe('응답 변환', () => {
    it('레포 노드를 IGithubRepoData로 바꾼다', async () => {
      fetchSpy.mockResolvedValue(jsonResponse(createBody([createNode()])))

      const repos = await client.fetchOwnedPublicRepos('gho_token')

      expect(repos).toEqual([
        {
          githubRepoId: '1296269',
          name: 'hello-world',
          description: '첫 레포',
          url: 'https://github.com/octocat/hello-world',
          primaryLanguage: 'TypeScript',
          stars: 42,
          pushedAt: new Date('2026-09-17T09:30:00Z'),
          languages: [
            { name: 'TypeScript', bytes: 9000 },
            { name: 'CSS', bytes: 1000 },
          ],
        },
      ])
    })

    it('레포가 0개이면 빈 배열을 돌려준다', async () => {
      fetchSpy.mockResolvedValue(jsonResponse(createBody([])))

      await expect(client.fetchOwnedPublicRepos('gho_token')).resolves.toEqual([])
    })

    it('설명·대표 언어·push 시각이 null이고 언어가 0개인 빈 레포도 그대로 받는다', async () => {
      const emptyRepoNode = createNode({ description: null, primaryLanguage: null, pushedAt: null, languages: { edges: [] } })
      fetchSpy.mockResolvedValue(jsonResponse(createBody([emptyRepoNode])))

      const repos = await client.fetchOwnedPublicRepos('gho_token')

      expect(repos).toEqual([expect.objectContaining({ description: null, primaryLanguage: null, pushedAt: null, languages: [] })])
    })

    it.each([
      ['languages가 null', { languages: null }],
      ['edges가 null', { languages: { edges: null } }],
      ['languages 키가 없음', { languages: undefined }],
    ])('%s이면 언어를 빈 배열로 본다', async (_, overrides) => {
      fetchSpy.mockResolvedValue(jsonResponse(createBody([createNode(overrides)])))

      const repos = await client.fetchOwnedPublicRepos('gho_token')

      expect(repos[0]?.languages).toEqual([])
    })

    it('빈 문자열 설명은 null로 바꾼다', async () => {
      fetchSpy.mockResolvedValue(jsonResponse(createBody([createNode({ description: '   ' })])))

      const repos = await client.fetchOwnedPublicRepos('gho_token')

      expect(repos[0]?.description).toBeNull()
    })

    it('모양이 깨진 언어 항목은 버리고 나머지만 남긴다', async () => {
      const edges = [
        null,
        { size: -5, node: { name: 'Go' } },
        { size: '10', node: { name: 'Rust' } },
        { size: 10, node: null },
        { size: 7, node: { name: 'C' } },
      ]
      fetchSpy.mockResolvedValue(jsonResponse(createBody([createNode({ languages: { edges } })])))

      const repos = await client.fetchOwnedPublicRepos('gho_token')

      expect(repos[0]?.languages).toEqual([{ name: 'C', bytes: 7 }])
    })

    it('null 노드와 databaseId가 없는 노드는 건너뛴다', async () => {
      const nodes = [null, createNode({ databaseId: null }), createNode({ databaseId: 7, name: 'kept' })]
      fetchSpy.mockResolvedValue(jsonResponse(createBody(nodes)))

      const repos = await client.fetchOwnedPublicRepos('gho_token')

      expect(repos.map(repo => repo.name)).toEqual(['kept'])
    })

    it('같은 databaseId가 두 번 오면 먼저 온 것만 남긴다', async () => {
      const nodes = [createNode({ databaseId: 7, name: 'first' }), createNode({ databaseId: 7, name: 'second' })]
      fetchSpy.mockResolvedValue(jsonResponse(createBody(nodes)))

      const repos = await client.fetchOwnedPublicRepos('gho_token')

      expect(repos.map(repo => repo.name)).toEqual(['first'])
    })

    it.each([
      ['별 수가 숫자가 아니면 0', { stargazerCount: null }, { stars: 0 }],
      ['push 시각을 읽을 수 없으면 null', { pushedAt: 'not-a-date' }, { pushedAt: null }],
    ])('%s으로 둔다', async (_, overrides, expected) => {
      fetchSpy.mockResolvedValue(jsonResponse(createBody([createNode(overrides)])))

      const repos = await client.fetchOwnedPublicRepos('gho_token')

      expect(repos[0]).toMatchObject(expected)
    })
  })

  describe('오류 분류', () => {
    it('401이면 GithubUnauthorizedError를 던진다', async () => {
      fetchSpy.mockResolvedValue(jsonResponse({ message: 'Bad credentials' }, 401))

      await expect(client.fetchOwnedPublicRepos('gho_revoked')).rejects.toBeInstanceOf(GithubUnauthorizedError)
    })

    it.each([[500], [502], [503], [403], [429]])('상태 코드가 %d이면 GithubUnavailableError를 던진다', async status => {
      fetchSpy.mockResolvedValue(jsonResponse({ message: 'nope' }, status))

      await expect(client.fetchOwnedPublicRepos('gho_token')).rejects.toBeInstanceOf(GithubUnavailableError)
    })

    it('네트워크 오류이면 GithubUnavailableError를 던진다', async () => {
      fetchSpy.mockRejectedValue(new TypeError('fetch failed'))

      await expect(client.fetchOwnedPublicRepos('gho_token')).rejects.toBeInstanceOf(GithubUnavailableError)
    })

    it('GitHub가 응답하지 않아 제한 시간 신호가 울리면 GithubUnavailableError를 던진다', async () => {
      const controller = new AbortController()
      jest.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
      fetchSpy.mockImplementation((_, init) => new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))))

      const pending = client.fetchOwnedPublicRepos('gho_token')
      controller.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))

      await expect(pending).rejects.toBeInstanceOf(GithubUnavailableError)
    })

    it('GraphQL errors가 있으면 GithubUnavailableError를 던진다', async () => {
      fetchSpy.mockResolvedValue(jsonResponse({ data: null, errors: [{ message: 'Something went wrong' }] }))

      await expect(client.fetchOwnedPublicRepos('gho_token')).rejects.toBeInstanceOf(GithubUnavailableError)
    })

    it('본문이 JSON이 아니면 GithubUnavailableError를 던진다', async () => {
      fetchSpy.mockResolvedValue(new Response('<html>bad gateway</html>', { status: 200 }))

      await expect(client.fetchOwnedPublicRepos('gho_token')).rejects.toBeInstanceOf(GithubUnavailableError)
    })

    it.each([
      ['data가 없음', {}],
      ['viewer가 null', { data: { viewer: null } }],
      ['nodes가 배열이 아님', { data: { viewer: { repositories: { nodes: null } } } }],
    ])('응답 모양이 다르면(%s) GithubUnavailableError를 던진다', async (_, body) => {
      fetchSpy.mockResolvedValue(jsonResponse(body))

      await expect(client.fetchOwnedPublicRepos('gho_token')).rejects.toBeInstanceOf(GithubUnavailableError)
    })

    it('오류 메시지에 토큰을 넣지 않는다', async () => {
      fetchSpy.mockResolvedValue(jsonResponse({ message: 'nope' }, 500))

      const error: unknown = await client.fetchOwnedPublicRepos('gho_secret').catch((caught: unknown) => caught)

      expect(String(error)).not.toContain('gho_secret')
    })
  })
})
