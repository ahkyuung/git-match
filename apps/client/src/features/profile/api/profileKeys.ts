export const profileKeys = {
  repos: ['users', 'me', 'repos'] as const,
  interestSuggestions: (query: string) => ['interests', 'suggestions', query] as const,
}
