export const matchKeys = {
  all: ['matches'] as const,
  list: () => [...matchKeys.all, 'list'] as const,
  detail: (matchId: number) => [...matchKeys.all, 'detail', matchId] as const,
}
