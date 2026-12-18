import { z } from 'zod'

import { BIO_MAX, DISPLAY_NAME_MAX, DISPLAY_NAME_MIN, GENDERS, MAX_AGE, MIN_AGE, REGIONS } from '@/lib/domain.constant'

const ageSchema = z
  .number({ error: '나이를 숫자로 입력해 주세요' })
  .int('나이는 정수여야 합니다')
  .min(MIN_AGE, `${MIN_AGE}세 이상이어야 합니다`)
  .max(MAX_AGE, `${MAX_AGE}세 이하여야 합니다`)

// 나이는 올해 − 출생연도로 세므로, 올해를 인자로 받아 검증 기준이 시계에 묶이지 않게 함
export const createProfileSchema = (currentYear: number) =>
  z
    .object({
      // 서버가 앞뒤 공백을 뺀 뒤 글자 수를 세므로 같은 순서로 맞춤
      displayName: z
        .string()
        .trim()
        .min(DISPLAY_NAME_MIN, `표시 이름은 ${DISPLAY_NAME_MIN}자 이상이어야 합니다`)
        .max(DISPLAY_NAME_MAX, `표시 이름은 ${DISPLAY_NAME_MAX}자 이하여야 합니다`),
      gender: z.enum(GENDERS, { error: '성별을 선택해 주세요' }),
      preferredGenders: z.array(z.enum(GENDERS)).min(1, '만나고 싶은 성별을 1개 이상 선택해 주세요'),
      birthYear: z
        .number({ error: '출생연도를 숫자로 입력해 주세요' })
        .int('출생연도는 정수여야 합니다')
        .min(currentYear - MAX_AGE, `만 ${MAX_AGE}세 이하만 가입할 수 있습니다`)
        .max(currentYear - MIN_AGE, `만 ${MIN_AGE}세 이상만 가입할 수 있습니다`),
      region: z.enum(REGIONS, { error: '지역을 선택해 주세요' }),
      bio: z.string().max(BIO_MAX, `한 줄 소개는 ${BIO_MAX}자 이하여야 합니다`),
      ageMin: ageSchema,
      ageMax: ageSchema,
      isSameRegionOnly: z.boolean(),
    })
    .refine(values => values.ageMin <= values.ageMax, {
      path: ['ageMax'],
      message: '최대 나이는 최소 나이 이상이어야 합니다',
    })

export type TProfileFormInput = z.input<ReturnType<typeof createProfileSchema>>
