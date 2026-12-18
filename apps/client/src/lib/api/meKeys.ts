export const meKeys = {
  all: ['users', 'me'] as const,
  detail: () => [...meKeys.all, 'detail'] as const,
}
