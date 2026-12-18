import { useState } from 'react'

import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Button, Checkbox, NativeSelect, Stack, Text, Textarea, TextInput } from '@mantine/core'
import { Controller, type DefaultValues, useForm } from 'react-hook-form'

import type { IProfileInput } from '@/lib/api/contract.interface'
import { useUpdateProfile } from '@/lib/api/useUpdateProfile'
import { GENDER_LABEL, GENDERS, type TGender } from '@/lib/domain.constant'

import { GENDER_OPTIONS, REGION_OPTIONS } from './ProfileForm.constant'
import { createProfileSchema, type TProfileFormInput } from './ProfileForm.schema'
import { findProfileFieldName, toErrorIssues, toFormErrorMessages } from './ProfileForm.util'

interface IProfileFormProps {
  defaultValues: DefaultValues<TProfileFormInput>
  submitLabel: string
  savedMessage?: string
  onSaved?: () => void
}

export default function ProfileForm({ defaultValues, submitLabel, savedMessage, onSaved }: IProfileFormProps) {
  // 폼이 떠 있는 동안 해가 바뀌어도 나이 기준이 흔들리지 않도록 처음 한 번만 만듦
  const [resolver] = useState(() => zodResolver(createProfileSchema(new Date().getFullYear())))
  const { mutate, error, isPending, isSuccess, reset } = useUpdateProfile()
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    setError,
  } = useForm<TProfileFormInput, unknown, IProfileInput>({ defaultValues, resolver })

  const formErrorMessages = error ? toFormErrorMessages(error) : []

  const handleValidSubmit = (values: IProfileInput) => {
    mutate(values, {
      onSuccess: () => onSaved?.(),
      onError: saveError => {
        for (const issue of toErrorIssues(saveError)) {
          const name = findProfileFieldName(issue.path)
          if (name) setError(name, { message: issue.message })
        }
      },
    })
  }

  // 요청을 보내지 않는 제출이므로 직전 요청의 저장 안내와 오류가 남지 않게 함
  const handleInvalidSubmit = () => reset()

  return (
    <form onSubmit={handleSubmit(handleValidSubmit, handleInvalidSubmit)} noValidate>
      <Stack>
        {formErrorMessages.length > 0 ? (
          <Alert color='red' title='프로필을 저장하지 못했습니다'>
            {formErrorMessages.map(message => (
              <Text key={message}>{message}</Text>
            ))}
          </Alert>
        ) : null}
        <TextInput label='표시 이름' error={errors.displayName?.message} {...register('displayName')} />
        <NativeSelect label='성별' data={GENDER_OPTIONS} error={errors.gender?.message} {...register('gender')} />
        <Controller
          control={control}
          name='preferredGenders'
          render={({ field }) => (
            <Checkbox.Group<TGender> label='만나고 싶은 성별' error={errors.preferredGenders?.message} value={field.value} onChange={field.onChange}>
              <Stack gap='xs' mt='xs'>
                {GENDERS.map(gender => (
                  <Checkbox key={gender} value={gender} label={GENDER_LABEL[gender]} />
                ))}
              </Stack>
            </Checkbox.Group>
          )}
        />
        <TextInput type='number' label='출생연도' error={errors.birthYear?.message} {...register('birthYear', { valueAsNumber: true })} />
        <NativeSelect label='지역' data={REGION_OPTIONS} error={errors.region?.message} {...register('region')} />
        <Textarea label='한 줄 소개' error={errors.bio?.message} {...register('bio')} />
        <TextInput type='number' label='원하는 최소 나이' error={errors.ageMin?.message} {...register('ageMin', { valueAsNumber: true })} />
        <TextInput type='number' label='원하는 최대 나이' error={errors.ageMax?.message} {...register('ageMax', { valueAsNumber: true })} />
        <Checkbox label='같은 지역만 보기' error={errors.isSameRegionOnly?.message} {...register('isSameRegionOnly')} />
        {isSuccess && savedMessage ? <Text role='status'>{savedMessage}</Text> : null}
        <Button type='submit' disabled={isPending}>
          {isPending ? '저장 중…' : submitLabel}
        </Button>
      </Stack>
    </form>
  )
}
