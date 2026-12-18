import { REPORT_DETAIL_MAX, REPORT_REASONS } from '../common/domain.constant'
import type { IErrorIssue } from '../common/error.constant'
import { countCharacters } from '../interests/interest.util'
import { REPORT_DETAIL_MESSAGE, REPORT_REASON_MESSAGE } from './reports.constant'

export const findReportIssues = (reason: string, detail: string): IErrorIssue[] => {
  const issues: IErrorIssue[] = []
  if (!REPORT_REASONS.some(knownReason => knownReason === reason)) issues.push({ path: 'reason', message: REPORT_REASON_MESSAGE })
  if (countCharacters(detail) > REPORT_DETAIL_MAX) issues.push({ path: 'detail', message: REPORT_DETAIL_MESSAGE })

  return issues
}
