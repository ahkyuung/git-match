import { Alert, Container, Loader, Stack, Title } from '@mantine/core'

import ProfileForm from '@/components/ProfileForm/ProfileForm'
import { PROFILE_FORM_DEFAULT_VALUES } from '@/components/ProfileForm/ProfileForm.constant'
import BlockedUsersSection from '@/features/blocks/components/BlockedUsersSection'
import { useReadMe } from '@/lib/api/useReadMe'

import DeleteAccountSection from './DeleteAccountSection'
import GithubSection from './GithubSection'
import InterestsSection from './InterestsSection'
import PinnedReposSection from './PinnedReposSection'

export default function ProfilePage() {
  const { data: me, error, isPending } = useReadMe()

  if (isPending) return <Loader aria-label='불러오는 중' />
  if (!me) return <Alert color='red'>{error?.message}</Alert>

  return (
    <Container size='sm'>
      <Stack gap='xl'>
        <Title order={1}>프로필</Title>
        <Stack component='section' aria-labelledby='profile-form-title'>
          <Title order={2} size='h3' id='profile-form-title'>
            기본 정보
          </Title>
          <ProfileForm defaultValues={me.profile ?? PROFILE_FORM_DEFAULT_VALUES} submitLabel='저장' savedMessage='프로필을 저장했습니다' />
        </Stack>
        <PinnedReposSection />
        <InterestsSection initialInterests={me.interests} />
        <GithubSection languages={me.languages} lastSyncedAt={me.lastSyncedAt} isGithubLinked={me.isGithubLinked} />
        <BlockedUsersSection />
        <DeleteAccountSection />
      </Stack>
    </Container>
  )
}
