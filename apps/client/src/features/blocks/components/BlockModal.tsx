import { Alert, Button, Group, Modal, Stack, Text } from '@mantine/core'

import { useCreateBlock } from '../api/useCreateBlock'

interface IBlockModalProps {
  userId: number
  opened: boolean
  onClose: () => void
  onDone: () => void
}

type TBlockConfirmProps = Omit<IBlockModalProps, 'opened'>

export default function BlockModal({ opened, ...confirmProps }: IBlockModalProps) {
  return (
    <Modal opened={opened} onClose={confirmProps.onClose} title='차단할까요?'>
      <BlockConfirm {...confirmProps} />
    </Modal>
  )
}

function BlockConfirm({ userId, onClose, onDone }: TBlockConfirmProps) {
  const { mutate, error, isPending } = useCreateBlock()

  const handleBlock = () => {
    mutate(userId, {
      onSuccess: () => {
        onDone()
        onClose()
      },
    })
  }

  return (
    <Stack>
      <Text>차단하면 서로의 카드에 나오지 않고, 매칭된 사이라면 매칭도 닫힙니다.</Text>
      {error ? <Alert color='red'>{error.message}</Alert> : null}
      <Group justify='flex-end'>
        <Button variant='default' disabled={isPending} onClick={onClose}>
          취소
        </Button>
        <Button color='red' disabled={isPending} onClick={handleBlock}>
          차단하기
        </Button>
      </Group>
    </Stack>
  )
}
