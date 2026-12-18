import type { TUserStatus } from '@/lib/domain.constant'

export type TAccess = 'guest' | TUserStatus

export const NAV_ITEMS = [
  { to: '/', label: '카드' },
  { to: '/matches', label: '매칭' },
  { to: '/profile', label: '프로필' },
] as const

export const ACCESS_HOME_PATH = {
  guest: '/login',
  onboarding: '/onboarding',
  active: '/',
} as const satisfies Record<TAccess, string>
