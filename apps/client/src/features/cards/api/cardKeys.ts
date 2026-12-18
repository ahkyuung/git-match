export const cardKeys = {
  all: ['cards'] as const,
  lists: () => [...cardKeys.all, 'list'] as const,
  list: (limit: number) => [...cardKeys.lists(), limit] as const,
}
