import { useState } from 'react'

import { Alert, Button, Group, Modal, Stack, Text, Title } from '@mantine/core'
import { useNavigate } from 'react-router-dom'

import { useDeleteAccount } from '../api/useDeleteAccount'

export default function DeleteAccountSection() {
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = useState(false)
  const { mutate, isPending, error } = useDeleteAccount()

  const handleConfirmClick = () => {
    mutate(undefined, { onSuccess: () => navigate('/login', { replace: true }) })
  }

  return (
    <Stack component='section' aria-labelledby='delete-account-title'>
      <Title order={2} size='h3' id='delete-account-title'>
        계정 삭제
      </Title>
      <Button color='red' variant='outline' onClick={() => setIsOpen(true)}>
        계정 삭제
      </Button>
      <Modal opened={isOpen} onClose={() => setIsOpen(false)} title='계정을 삭제할까요?'>
        <Stack>
          <Text>계정과 프로필, 매칭, 메시지가 모두 삭제되며 되돌릴 수 없습니다.</Text>
          {error ? <Alert color='red'>{error.message}</Alert> : null}
          <Group justify='flex-end'>
            <Button variant='default' onClick={() => setIsOpen(false)}>
              취소
            </Button>
            <Button color='red' disabled={isPending} onClick={handleConfirmClick}>
              삭제하기
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
