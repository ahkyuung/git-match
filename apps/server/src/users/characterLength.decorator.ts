import { ValidateBy, type ValidationOptions } from 'class-validator'

import { countCharacters } from '../interests/interest.util'

export const CharacterLength = (min: number, max: number, options: ValidationOptions): PropertyDecorator =>
  ValidateBy(
    {
      name: 'characterLength',
      constraints: [min, max],
      validator: {
        validate: (value: unknown): boolean => {
          if (typeof value !== 'string') return false

          const count = countCharacters(value)
          return count >= min && count <= max
        },
      },
    },
    options
  )
