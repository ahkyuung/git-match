import { type FormEvent, useState } from 'react'

import { Alert, Badge, Button, Group, Stack, Text, TextInput, Title } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'

import { INTEREST_MAX_COUNT, INTEREST_NAME_MAX } from '@/lib/domain.constant'
import type { Nullable } from '@/lib/types'

import { useReadInterestSuggestions } from '../api/useReadInterestSuggestions'
import { useUpdateInterests } from '../api/useUpdateInterests'
import { toErrorMessages } from '../profile.util'
import { SUGGESTION_DEBOUNCE_MS } from './InterestsSection.constant'

interface IInterestsSectionProps {
  initialInterests: string[]
}

export default function InterestsSection({ initialInterests }: IInterestsSectionProps) {
  const [interests, setInterests] = useState(initialInterests)
  const [input, setInput] = useState('')
  const [inputError, setInputError] = useState<Nullable<string>>(null)
  const [isInputEntered, setIsInputEntered] = useState(false)
  const [debouncedInput] = useDebouncedValue(input.trim().toLowerCase(), SUGGESTION_DEBOUNCE_MS)
  const { data: suggestions = [] } = useReadInterestSuggestions(debouncedInput, isInputEntered)
  const { mutate, isPending, isSuccess, error, reset } = useUpdateInterests()

  const isFull = interests.length >= INTEREST_MAX_COUNT
  const visibleSuggestions = suggestions.filter(name => !interests.includes(name))

  const addInterest = (rawName: string) => {
    const name = rawName.trim().toLowerCase()

    if (name === '') return
    if (name.length > INTEREST_NAME_MAX) {
      setInputError(`관심사는 ${INTEREST_NAME_MAX}자 이하여야 합니다`)
      return
    }
    if (isFull) {
      setInputError(`관심사는 최대 ${INTEREST_MAX_COUNT}개까지 고를 수 있습니다`)
      return
    }

    reset()
    setInputError(null)
    setInput('')
    setInterests(current => (current.includes(name) ? current : [...current, name]))
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    addInterest(input)
  }

  const handleRemoveClick = (name: string) => {
    reset()
    setInterests(current => current.filter(interest => interest !== name))
  }

  const handleSaveClick = () => {
    mutate(interests)
  }

  return (
    <Stack component='section' aria-labelledby='interests-title'>
      <Title order={2} size='h3' id='interests-title'>
        관심사
      </Title>
      <Text size='sm'>
        최대 {INTEREST_MAX_COUNT}개, 각 {INTEREST_NAME_MAX}자 이하 ({interests.length}/{INTEREST_MAX_COUNT})
      </Text>
      <Group>
        {interests.map(name => (
          <Badge
            key={name}
            size='lg'
            variant='light'
            tt='none'
            rightSection={
              <Button size='compact-xs' variant='subtle' aria-label={`${name} 삭제`} onClick={() => handleRemoveClick(name)}>
                x
              </Button>
            }
          >
            {name}
          </Badge>
        ))}
      </Group>
      <form onSubmit={handleSubmit}>
        <Group align='flex-start'>
          <TextInput
            aria-label='관심사 입력'
            placeholder='예: react'
            value={input}
            error={inputError}
            onFocus={() => setIsInputEntered(true)}
            onChange={event => setInput(event.currentTarget.value)}
          />
          <Button type='submit' variant='default'>
            추가
          </Button>
        </Group>
      </form>
      {visibleSuggestions.length > 0 ? (
        <Group aria-label='관심사 제안'>
          {visibleSuggestions.map(name => (
            <Button key={name} size='compact-sm' variant='outline' onClick={() => addInterest(name)}>
              {name}
            </Button>
          ))}
        </Group>
      ) : null}
      {error ? (
        <Alert color='red'>
          {toErrorMessages(error).map(message => (
            <Text key={message}>{message}</Text>
          ))}
        </Alert>
      ) : null}
      {isSuccess ? <Text role='status'>관심사를 저장했습니다</Text> : null}
      <Button onClick={handleSaveClick} disabled={isPending}>
        {isPending ? '저장 중…' : '관심사 저장'}
      </Button>
    </Stack>
  )
}
