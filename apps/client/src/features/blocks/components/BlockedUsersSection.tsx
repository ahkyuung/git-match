import { Alert, Button, Center, Group, List, Loader, Stack, Text, Title } from '@mantine/core'

import { useDeleteBlock } from '../api/useDeleteBlock'
import { useReadBlocks } from '../api/useReadBlocks'

export default function BlockedUsersSection() {
  return (
    <Stack component='section' aria-labelledby='blocked-users-title'>
      <Title order={2} size='h3' id='blocked-users-title'>
        차단한 사용자
      </Title>
      <BlockedUsers />
    </Stack>
  )
}

function BlockedUsers() {
  const { data: blocks, error, isPending, refetch } = useReadBlocks()
  const { mutate: unblock, isPending: isUnblocking, error: unblockError } = useDeleteBlock()

  if (isPending) {
    return (
      <Center>
        <Loader role='status' aria-label='불러오는 중' />
      </Center>
    )
  }

  if (!blocks) {
    return (
      <Stack align='flex-start'>
        <Alert color='red'>{error?.message}</Alert>
        <Button onClick={() => refetch()}>다시 불러오기</Button>
      </Stack>
    )
  }

  if (blocks.length === 0) return <Text>차단한 사용자가 없습니다</Text>

  return (
    <Stack>
      {unblockError ? <Alert color='red'>{unblockError.message}</Alert> : null}
      <List listStyleType='none' spacing='xs'>
        {blocks.map(block => (
          <List.Item key={block.userId}>
            <Group justify='space-between'>
              <Text>{block.displayName}</Text>
              <Button variant='default' size='xs' disabled={isUnblocking} onClick={() => unblock(block.userId)}>
                해제
              </Button>
            </Group>
          </List.Item>
        ))}
      </List>
    </Stack>
  )
}
