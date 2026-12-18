import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Button, Group, Modal, NativeSelect, Stack, Textarea } from '@mantine/core'
import { useForm } from 'react-hook-form'

import { toErrorIssues } from '@/components/ProfileForm/ProfileForm.util'
import { ApiError } from '@/lib/api/http'
import { REPORT_DETAIL_MAX } from '@/lib/domain.constant'

import { useCreateReport } from '../api/useCreateReport'
import { ALREADY_REPORTED_MESSAGE, REPORT_FIELD_NAMES, REPORT_REASON_OPTIONS } from '../blocks.constant'
import { reportSchema, type TReportFormInput, type TReportFormOutput } from './ReportModal.schema'

interface IReportModalProps {
  userId: number
  opened: boolean
  onClose: () => void
  onDone: () => void
}

type TReportFormProps = Omit<IReportModalProps, 'opened'>

export default function ReportModal({ opened, ...formProps }: IReportModalProps) {
  return (
    <Modal opened={opened} onClose={formProps.onClose} title='신고하기'>
      <ReportForm {...formProps} />
    </Modal>
  )
}

function ReportForm({ userId, onClose, onDone }: TReportFormProps) {
  const { mutate, error, isPending } = useCreateReport()
  const {
    formState: { errors },
    handleSubmit,
    register,
    setError,
    watch,
  } = useForm<TReportFormInput, unknown, TReportFormOutput>({ defaultValues: { detail: '' }, resolver: zodResolver(reportSchema) })

  const fieldIssues = error ? toErrorIssues(error) : []
  const unattachedMessages = fieldIssues
    .filter(issue => !REPORT_FIELD_NAMES.some(name => name === issue.path.split('.')[0]))
    .map(issue => issue.message)
  const isConflict = error instanceof ApiError && error.code === 'CONFLICT'
  const alertMessage = isConflict ? ALREADY_REPORTED_MESSAGE : error && fieldIssues.length === 0 ? error.message : unattachedMessages.join(' ')

  const handleValidSubmit = ({ reason, detail }: TReportFormOutput) => {
    mutate(
      { userId, reason, detail: detail === '' ? undefined : detail },
      {
        onSuccess: () => {
          onDone()
          onClose()
        },
        onError: reportError => {
          for (const issue of toErrorIssues(reportError)) {
            const name = REPORT_FIELD_NAMES.find(fieldName => fieldName === issue.path.split('.')[0])
            if (name) setError(name, { message: issue.message })
          }
        },
      }
    )
  }

  return (
    <form onSubmit={handleSubmit(handleValidSubmit)} noValidate>
      <Stack>
        {alertMessage ? <Alert color='red'>{alertMessage}</Alert> : null}
        <NativeSelect label='사유' data={REPORT_REASON_OPTIONS} error={errors.reason?.message} {...register('reason')} />
        <Textarea
          label='상세 내용'
          description={`${watch('detail').length}/${REPORT_DETAIL_MAX}`}
          error={errors.detail?.message}
          {...register('detail')}
        />
        <Group justify='flex-end'>
          <Button variant='default' disabled={isPending} onClick={onClose}>
            취소
          </Button>
          <Button type='submit' color='red' disabled={isPending}>
            신고하기
          </Button>
        </Group>
      </Stack>
    </form>
  )
}
