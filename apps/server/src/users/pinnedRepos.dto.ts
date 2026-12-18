import { IsArray, IsInt, Min } from 'class-validator'

import { REPO_ID_MESSAGE } from './users.constant'

export class PinnedReposDto {
  @IsArray({ message: '고른 레포를 목록으로 보내 주세요' })
  @IsInt({ each: true, message: REPO_ID_MESSAGE })
  @Min(1, { each: true, message: REPO_ID_MESSAGE })
  repoIds: number[]
}
