export const messageKeys = {
  all: ['messages'] as const,
  lists: () => [...messageKeys.all, 'list'] as const,
  list: (matchId: number) => [...messageKeys.lists(), matchId] as const,
}
