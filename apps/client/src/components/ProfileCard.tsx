import { Anchor, Avatar, Badge, Card, Group, Stack, Text, Title } from '@mantine/core'

import type { ICardRepoResponse, ICardResponse, IRepoResponse } from '@/lib/api/contract.interface'
import { REGION_LABEL } from '@/lib/domain.constant'

import { COMMON_COLOR } from './ProfileCard.constant'

interface IProfileCardProps {
  card: ICardResponse
  // 값이 있으면 링크가 있는 저장소로 보여줌 (매칭 이후에만 받음)
  linkedRepos?: IRepoResponse[]
}

interface IRepoSummaryProps {
  repo: ICardRepoResponse
}

const toCommonLabel = (label: string, isCommon: boolean): string => (isCommon ? `${label} · 공통` : label)

export default function ProfileCard({ card, linkedRepos }: IProfileCardProps) {
  return (
    <Card withBorder>
      <Stack>
        <Group>
          <Avatar src={card.avatarUrl} alt={card.displayName} size='xl' />
          <div>
            <Title order={3}>{card.displayName}</Title>
            <Text c='dimmed'>
              {card.age}세 · {REGION_LABEL[card.region]}
            </Text>
          </div>
        </Group>
        <Text>{card.bio}</Text>

        <Stack gap='xs'>
          <Title order={4}>언어</Title>
          <Group gap='xs'>
            {card.languages.map(language => {
              const isCommon = card.commonLanguages.includes(language.name)

              return (
                <Badge key={language.name} variant='light' color={isCommon ? COMMON_COLOR : undefined}>
                  {toCommonLabel(`${language.name} ${language.percentage}%`, isCommon)}
                </Badge>
              )
            })}
          </Group>
        </Stack>

        <Stack gap='xs'>
          <Title order={4}>대표 프로젝트</Title>
          {linkedRepos
            ? linkedRepos.map(repo => (
                <Stack key={repo.id} gap={0}>
                  <Anchor href={repo.url} target='_blank' rel='noreferrer'>
                    {repo.name}
                  </Anchor>
                  <RepoSummary repo={repo} />
                </Stack>
              ))
            : card.pinnedRepos.map(repo => (
                <Stack key={repo.name} gap={0}>
                  <Text fw={500}>{repo.name}</Text>
                  <RepoSummary repo={repo} />
                </Stack>
              ))}
        </Stack>

        <Stack gap='xs'>
          <Title order={4}>관심사</Title>
          <Group gap='xs'>
            {card.interests.map(interest => {
              const isCommon = card.commonInterests.includes(interest)

              return (
                <Badge key={interest} variant='outline' color={isCommon ? COMMON_COLOR : undefined}>
                  {toCommonLabel(interest, isCommon)}
                </Badge>
              )
            })}
          </Group>
        </Stack>
      </Stack>
    </Card>
  )
}

function RepoSummary({ repo }: IRepoSummaryProps) {
  const stars = `★ ${repo.stars}`

  return (
    <>
      {repo.description ? <Text size='sm'>{repo.description}</Text> : null}
      <Text size='sm' c='dimmed'>
        {repo.primaryLanguage ? `${repo.primaryLanguage} · ${stars}` : stars}
      </Text>
    </>
  )
}
