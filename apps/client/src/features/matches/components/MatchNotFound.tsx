import { Anchor, Stack, Text } from '@mantine/core'
import { Link } from 'react-router-dom'

export default function MatchNotFound() {
  return (
    <Stack align='flex-start'>
      <Text>매칭을 찾을 수 없습니다</Text>
      <Anchor component={Link} to='/matches'>
        매칭 목록으로
      </Anchor>
    </Stack>
  )
}
