import { ApiError } from '@/lib/api/http'

// 서버가 항목별 사유를 주면 대표 문구보다 구체적이므로 그것을 보여줌
export const toErrorMessages = (error: Error): string[] => {
  const issues = error instanceof ApiError ? (error.issues ?? []) : []

  return issues.length > 0 ? [...new Set(issues.map(issue => issue.message))] : [error.message]
}
