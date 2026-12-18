import { useQuery } from '@tanstack/react-query'

import { getInterestSuggestions } from './accountApi'
import { profileKeys } from './profileKeys'

// 빈 검색어는 서버가 많이 쓰인 관심사를 돌려주므로 그대로 보냄
export const useReadInterestSuggestions = (query: string, isEnabled: boolean) =>
  useQuery({
    queryKey: profileKeys.interestSuggestions(query),
    queryFn: () => getInterestSuggestions(query),
    enabled: isEnabled,
  })
