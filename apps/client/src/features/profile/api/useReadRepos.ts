import { useQuery } from '@tanstack/react-query'

import { getRepos } from './accountApi'
import { profileKeys } from './profileKeys'

export const useReadRepos = () => useQuery({ queryKey: profileKeys.repos, queryFn: getRepos })
