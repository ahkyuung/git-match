import { useMutation } from '@tanstack/react-query'

import { postRead } from './messageApi'

export const useUpdateRead = () => useMutation({ mutationFn: postRead })
