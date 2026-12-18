import { Container, Stack, Title } from '@mantine/core'
import { useNavigate } from 'react-router-dom'

import ProfileForm from '@/components/ProfileForm/ProfileForm'
import { PROFILE_FORM_DEFAULT_VALUES } from '@/components/ProfileForm/ProfileForm.constant'

export default function OnboardingPage() {
  const navigate = useNavigate()

  return (
    <Container size='sm' py='xl'>
      <Stack>
        <Title order={1}>온보딩</Title>
        <ProfileForm defaultValues={PROFILE_FORM_DEFAULT_VALUES} submitLabel='시작하기' onSaved={() => navigate('/', { replace: true })} />
      </Stack>
    </Container>
  )
}
