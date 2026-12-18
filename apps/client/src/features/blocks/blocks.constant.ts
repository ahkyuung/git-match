import type { IReportRequest } from '@/lib/api/contract.interface'
import { REPORT_REASON_LABEL, REPORT_REASONS } from '@/lib/domain.constant'

export const REPORT_REASON_OPTIONS = [{ value: '', label: '선택' }, ...REPORT_REASONS.map(value => ({ value, label: REPORT_REASON_LABEL[value] }))]

export const REPORT_FIELD_NAMES = ['reason', 'detail'] as const satisfies readonly (keyof IReportRequest)[]

export const ALREADY_REPORTED_MESSAGE = '이미 신고한 사용자입니다'
