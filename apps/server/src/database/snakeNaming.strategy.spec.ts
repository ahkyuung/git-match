import { SnakeNamingStrategy, toSnakeCase } from './snakeNaming.strategy'

describe('toSnakeCase', () => {
  it.each([
    ['githubId', 'github_id'],
    ['isSameRegionOnly', 'is_same_region_only'],
    ['userAId', 'user_a_id'],
    ['id', 'id'],
  ])('%s이면 %s로 바꾼다', (input, expected) => {
    expect(toSnakeCase(input)).toBe(expected)
  })
})

describe('SnakeNamingStrategy', () => {
  const strategy = new SnakeNamingStrategy()

  it('속성 이름이면 snake_case 컬럼 이름을 만든다', () => {
    expect(strategy.columnName('lastSyncedAt', undefined, [])).toBe('last_synced_at')
  })

  it('컬럼 이름을 직접 줬으면 그 이름을 쓴다', () => {
    expect(strategy.columnName('githubTokenEncrypted', 'github_token_encrypted', [])).toBe('github_token_encrypted')
  })

  it('관계 이름과 참조 컬럼이면 조인 컬럼 이름을 만든다', () => {
    expect(strategy.joinColumnName('user', 'id')).toBe('user_id')
  })
})
