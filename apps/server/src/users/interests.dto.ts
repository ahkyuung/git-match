import { IsArray, IsString } from 'class-validator'

export class InterestsDto {
  @IsArray({ message: '관심사를 목록으로 보내 주세요' })
  @IsString({ each: true, message: '관심사는 글자로 입력해 주세요' })
  names: string[]
}
