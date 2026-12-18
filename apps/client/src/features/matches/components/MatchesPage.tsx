import { Alert, Avatar, Badge, Card, Center, Group, Loader, Stack, Text, Title } from '@mantine/core'
import { Link } from 'react-router-dom'

import { useReadMatches } from '../api/useReadMatches'

export default function MatchesPage() {
  const { data: matches, error, isPending } = useReadMatches()

  if (isPending) {
    return (
      <Center>
        <Loader role='status' aria-label='불러오는 중' />
      </Center>
    )
  }

  if (!matches) return <Alert color='red'>{error?.message}</Alert>

  return (
    <Stack>
      <Title order={2}>매칭</Title>
      {matches.length === 0 ? <Text>아직 매칭이 없습니다</Text> : null}
      {matches.map(match => (
        <Card key={match.id} withBorder component={Link} to={`/matches/${match.id}`}>
          <Group justify='space-between' wrap='nowrap'>
            <Group wrap='nowrap'>
              <Avatar src={match.partner.avatarUrl} alt={match.partner.displayName} />
              <div>
                <Text fw={500}>{match.partner.displayName}</Text>
                <Text size='sm' c='dimmed'>
                  {match.lastMessage?.content ?? '아직 대화가 없습니다'}
                </Text>
              </div>
            </Group>
            {match.unreadCount > 0 ? (
              <Badge color='red' aria-label={`안 읽은 메시지 ${match.unreadCount}개`}>
                {match.unreadCount}
              </Badge>
            ) : null}
          </Group>
        </Card>
      ))}
    </Stack>
  )
}
