import { Transform, type TransformFnParams } from 'class-transformer'
import { ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, Max, Min } from 'class-validator'

import type { IProfileInput } from '../common/contract.interface'
import {
  BIO_MAX,
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
  GENDERS,
  MAX_AGE,
  MIN_AGE,
  REGIONS,
  type TGender,
  type TRegion,
} from '../common/domain.constant'
import { CharacterLength } from './characterLength.decorator'
import { AGE_RANGE_MESSAGE } from './users.constant'

const trimString = ({ value }: TransformFnParams): unknown => (typeof value === 'string' ? value.trim() : value)

export class ProfileInputDto implements IProfileInput {
  @Transform(trimString)
  @CharacterLength(DISPLAY_NAME_MIN, DISPLAY_NAME_MAX, { message: `표시 이름은 ${DISPLAY_NAME_MIN}~${DISPLAY_NAME_MAX}자로 입력해 주세요` })
  displayName: string

  @IsIn(GENDERS, { message: '성별을 골라 주세요' })
  gender: TGender

  @IsArray({ message: '만나고 싶은 성별을 목록으로 보내 주세요' })
  @ArrayMinSize(1, { message: '만나고 싶은 성별을 하나 이상 골라 주세요' })
  @ArrayUnique({ message: '만나고 싶은 성별에 같은 값이 두 번 있습니다' })
  @IsIn(GENDERS, { each: true, message: '만나고 싶은 성별 값이 올바르지 않습니다' })
  preferredGenders: TGender[]

  @IsInt({ message: '출생연도를 숫자로 입력해 주세요' })
  birthYear: number

  @IsIn(REGIONS, { message: '지역을 골라 주세요' })
  region: TRegion

  @CharacterLength(0, BIO_MAX, { message: `소개는 ${BIO_MAX}자까지 쓸 수 있습니다` })
  bio: string

  @IsInt({ message: AGE_RANGE_MESSAGE })
  @Min(MIN_AGE, { message: AGE_RANGE_MESSAGE })
  @Max(MAX_AGE, { message: AGE_RANGE_MESSAGE })
  ageMin: number

  @IsInt({ message: AGE_RANGE_MESSAGE })
  @Min(MIN_AGE, { message: AGE_RANGE_MESSAGE })
  @Max(MAX_AGE, { message: AGE_RANGE_MESSAGE })
  ageMax: number

  @IsBoolean({ message: '같은 지역만 보기 여부를 골라 주세요' })
  isSameRegionOnly: boolean
}
