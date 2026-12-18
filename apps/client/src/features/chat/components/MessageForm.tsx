import type { KeyboardEvent } from 'react'

import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Button, Group, Stack, Text, Textarea } from '@mantine/core'
import { useForm, useWatch } from 'react-hook-form'

import { MESSAGE_MAX } from '@/lib/domain.constant'

import { useCreateMessage } from '../api/useCreateMessage'
import { MESSAGE_COUNTER_MIN, MESSAGE_FORM_DEFAULT_VALUES } from '../chat.constant'
import { messageSchema, type TMessageInput } from '../chat.schema'

interface IMessageFormProps {
  matchId: number
}

export default function MessageForm({ matchId }: IMessageFormProps) {
  const { mutate: createMessage, error, isPending, reset: resetCreateMessage } = useCreateMessage()
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    reset,
  } = useForm<TMessageInput>({ defaultValues: MESSAGE_FORM_DEFAULT_VALUES, resolver: zodResolver(messageSchema) })
  const content = useWatch({ control, name: 'content' })

  const contentLength = content.trim().length
  const isCounterVisible = contentLength >= MESSAGE_COUNTER_MIN

  const handleValidSubmit = (values: TMessageInput) => {
    if (isPending) return

    createMessage({ matchId, content: values.content }, { onSuccess: () => reset() })
  }

  // 요청을 보내지 않는 제출이므로 직전 전송의 오류가 남지 않게 함
  const handleInvalidSubmit = () => resetCreateMessage()

  const handleFormSubmit = handleSubmit(handleValidSubmit, handleInvalidSubmit)

  const handleContentKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // 한글 조합을 끝내는 Enter까지 전송으로 받으면 조합 중이던 글자가 한 번 더 보내짐
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return

    event.preventDefault()
    handleFormSubmit()
  }

  return (
    <form onSubmit={handleFormSubmit} noValidate>
      <Stack gap='xs'>
        {error ? <Alert color='red'>{error.message}</Alert> : null}
        <Textarea
          aria-label='메시지 입력'
          placeholder='메시지를 입력하세요 (Shift+Enter로 줄바꿈)'
          rows={2}
          error={errors.content?.message}
          {...register('content')}
          onKeyDown={handleContentKeyDown}
        />
        <Group justify='space-between'>
          <Text size='xs' c={contentLength > MESSAGE_MAX ? 'red' : 'dimmed'}>
            {isCounterVisible ? `${contentLength} / ${MESSAGE_MAX}` : null}
          </Text>
          <Button type='submit' disabled={isPending}>
            보내기
          </Button>
        </Group>
      </Stack>
    </form>
  )
}
