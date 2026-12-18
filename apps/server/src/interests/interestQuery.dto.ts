import { IsOptional, IsString } from 'class-validator'

export class InterestQueryDto {
  @IsOptional()
  @IsString({ message: 'query는 문자열 하나여야 합니다' })
  query?: string
}
