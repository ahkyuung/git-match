import { VALID_PROFILE_INPUT } from '../../test/constants/users.constant'
import { ApiException } from '../common/api.exception'
import { createValidationPipe } from '../common/validation.pipe'
import { ProfileInputDto } from './profileInput.dto'

const validate = (body: unknown): Promise<unknown> => createValidationPipe().transform(body, { type: 'body', metatype: ProfileInputDto })

const findIssuePaths = async (body: unknown): Promise<string[]> => {
  try {
    await validate(body)
  } catch (error) {
    if (error instanceof ApiException) return (error.issues ?? []).map(issue => issue.path)
    throw error
  }
  return []
}

describe('ProfileInputDto', () => {
  it('올바른 입력이면 그대로 통과시킨다', async () => {
    await expect(validate(VALID_PROFILE_INPUT)).resolves.toEqual(VALID_PROFILE_INPUT)
  })

  it('표시 이름 앞뒤에 공백이 있으면 떼어 낸다', async () => {
    await expect(validate({ ...VALID_PROFILE_INPUT, displayName: '  옥토  ' })).resolves.toMatchObject({ displayName: '옥토' })
  })

  it.each([
    ['표시 이름이 2자', { displayName: '옥토' }],
    ['표시 이름이 20자', { displayName: '가'.repeat(20) }],
    ['표시 이름이 이모지 20개', { displayName: '🎸'.repeat(20) }],
    ['소개가 300자', { bio: '가'.repeat(300) }],
    ['소개가 이모지 300개', { bio: '🎸'.repeat(300) }],
    ['나이 범위가 19~19', { ageMin: 19, ageMax: 19 }],
    ['만나고 싶은 성별이 셋 다', { preferredGenders: ['male', 'female', 'nonbinary'] }],
  ])('%s이면 통과시킨다', async (_label, overrides) => {
    await expect(findIssuePaths({ ...VALID_PROFILE_INPUT, ...overrides })).resolves.toEqual([])
  })

  it.each([
    ['표시 이름이 1자', { displayName: '옥' }, 'displayName'],
    ['표시 이름이 21자', { displayName: '가'.repeat(21) }, 'displayName'],
    ['표시 이름이 공백뿐', { displayName: '    ' }, 'displayName'],
    // 변형 선택자가 붙은 이모지는 DB에서 두 글자라 20개면 40자
    ['표시 이름이 두 글자짜리 이모지 20개', { displayName: '❤️'.repeat(20) }, 'displayName'],
    ['표시 이름이 숫자', { displayName: 12 }, 'displayName'],
    ['성별이 목록에 없는 값', { gender: 'other' }, 'gender'],
    ['만나고 싶은 성별이 빈 배열', { preferredGenders: [] }, 'preferredGenders'],
    ['만나고 싶은 성별에 중복', { preferredGenders: ['male', 'male'] }, 'preferredGenders'],
    ['만나고 싶은 성별에 목록에 없는 값', { preferredGenders: ['male', 'other'] }, 'preferredGenders'],
    ['만나고 싶은 성별이 배열이 아님', { preferredGenders: 'male' }, 'preferredGenders'],
    ['출생연도가 문자열', { birthYear: '1995' }, 'birthYear'],
    ['출생연도가 소수', { birthYear: 1995.5 }, 'birthYear'],
    ['지역이 목록에 없는 값', { region: 'tokyo' }, 'region'],
    ['소개가 301자', { bio: '가'.repeat(301) }, 'bio'],
    ['소개가 null', { bio: null }, 'bio'],
    ['최소 나이가 18', { ageMin: 18 }, 'ageMin'],
    ['최대 나이가 100', { ageMax: 100 }, 'ageMax'],
    ['최대 나이가 소수', { ageMax: 30.5 }, 'ageMax'],
    ['같은 지역만 보기가 문자열', { isSameRegionOnly: 'true' }, 'isSameRegionOnly'],
  ])('%s이면 그 필드의 issue와 함께 거부한다', async (_label, overrides, path) => {
    const paths = await findIssuePaths({ ...VALID_PROFILE_INPUT, ...overrides })

    expect(new Set(paths)).toEqual(new Set([path]))
  })

  it('필드가 모두 빠졌으면 필드마다 issue를 준다', async () => {
    const paths = await findIssuePaths({})

    expect(new Set(paths)).toEqual(new Set(Object.keys(VALID_PROFILE_INPUT)))
  })

  it('계약에 없는 필드가 있으면 거부한다', async () => {
    await expect(findIssuePaths({ ...VALID_PROFILE_INPUT, status: 'active' })).resolves.toEqual(['status'])
  })

  it('거부할 때 한국어 문구를 준다', async () => {
    await expect(validate({ ...VALID_PROFILE_INPUT, bio: '가'.repeat(301) })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      issues: [{ path: 'bio', message: '소개는 300자까지 쓸 수 있습니다' }],
    })
  })
})
