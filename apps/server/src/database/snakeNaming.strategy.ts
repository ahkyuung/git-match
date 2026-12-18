import { DefaultNamingStrategy, type NamingStrategyInterface } from 'typeorm'

export const toSnakeCase = (name: string): string =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1_$2')
    .toLowerCase()

export class SnakeNamingStrategy extends DefaultNamingStrategy implements NamingStrategyInterface {
  override columnName(propertyName: string, customName: string | undefined, embeddedPrefixes: string[]): string {
    return toSnakeCase([...embeddedPrefixes, customName ?? propertyName].join('_'))
  }

  override relationName(propertyName: string): string {
    return toSnakeCase(propertyName)
  }

  override joinColumnName(relationName: string, referencedColumnName: string): string {
    return toSnakeCase(`${relationName}_${referencedColumnName}`)
  }

  override joinTableColumnName(tableName: string, propertyName?: string, columnName?: string): string {
    return toSnakeCase(`${tableName}_${columnName ?? propertyName}`)
  }
}
