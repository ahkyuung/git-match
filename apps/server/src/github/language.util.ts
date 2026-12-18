import { LANGUAGE_MAX_COUNT } from '../common/domain.constant'
import { PERCENT, PERCENTAGE_DECIMAL_SCALE } from './github.constant'
import type { IGithubRepoData, ILanguageShare } from './github.interface'

export const aggregateLanguages = (repos: IGithubRepoData[]): ILanguageShare[] => {
  const bytesByName = new Map<string, number>()
  for (const language of repos.flatMap(repo => repo.languages)) {
    bytesByName.set(language.name, (bytesByName.get(language.name) ?? 0) + language.bytes)
  }

  const totalBytes = [...bytesByName.values()].reduce((sum, bytes) => sum + bytes, 0)
  if (totalBytes <= 0) return []

  return [...bytesByName.entries()]
    .filter(([, bytes]) => bytes > 0)
    .sort(([nameA, bytesA], [nameB, bytesB]) => bytesB - bytesA || (nameA < nameB ? -1 : 1))
    .slice(0, LANGUAGE_MAX_COUNT)
    .map(([name, bytes]) => ({
      name,
      bytes,
      percentage: Math.round((bytes / totalBytes) * PERCENT * PERCENTAGE_DECIMAL_SCALE) / PERCENTAGE_DECIMAL_SCALE,
    }))
}
