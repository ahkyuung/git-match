import type { IErrorIssue, IProfileInput } from '@/lib/api/contract.interface'
import { ApiError } from '@/lib/api/http'
import type { Nullable } from '@/lib/types'

import { PROFILE_FIELD_NAMES } from './ProfileForm.constant'

export const findProfileFieldName = (path: string): Nullable<keyof IProfileInput> => {
  const [head] = path.split('.')

  return PROFILE_FIELD_NAMES.find(name => name === head) ?? null
}

export const toErrorIssues = (error: Error): IErrorIssue[] => (error instanceof ApiError ? (error.issues ?? []) : [])

// 필드에 붙일 수 없는 문구만 추림. issues가 없으면 대표 문구가 유일한 설명임
export const toFormErrorMessages = (error: Error): string[] => {
  const issues = toErrorIssues(error)
  if (issues.length === 0) return [error.message]

  return [...new Set(issues.filter(issue => !findProfileFieldName(issue.path)).map(issue => issue.message))]
}
