import { IsIn, IsInt, IsOptional, Min } from 'class-validator'

import { REPORT_DETAIL_MAX, REPORT_REASONS, type TReportReason } from '../common/domain.constant'
import { CharacterLength } from '../users/characterLength.decorator'
import { REPORT_DETAIL_MESSAGE, REPORT_REASON_MESSAGE, REPORT_USER_ID_MESSAGE } from './reports.constant'

export class ReportDto {
  @IsInt({ message: REPORT_USER_ID_MESSAGE })
  @Min(1, { message: REPORT_USER_ID_MESSAGE })
  userId: number

  @IsIn(REPORT_REASONS, { message: REPORT_REASON_MESSAGE })
  reason: TReportReason

  @IsOptional()
  @CharacterLength(0, REPORT_DETAIL_MAX, { message: REPORT_DETAIL_MESSAGE })
  detail?: string
}
