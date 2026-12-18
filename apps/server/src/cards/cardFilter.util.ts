import { calculateAge } from '../common/age.util'
import type { TGender, TRegion } from '../common/domain.constant'

export interface IEligibilityInput {
  gender: TGender
  preferredGenders: TGender[]
  birthYear: number
  region: TRegion
  ageMin: number
  ageMax: number
  isSameRegionOnly: boolean
}

const isAcceptedBy = (chooser: IEligibilityInput, other: IEligibilityInput, now: Date): boolean => {
  const otherAge = calculateAge(other.birthYear, now)

  return chooser.preferredGenders.includes(other.gender) && otherAge >= chooser.ageMin && otherAge <= chooser.ageMax
}

export const isMutuallyEligible = (viewer: IEligibilityInput, candidate: IEligibilityInput, now: Date): boolean => {
  const isRegionRequired = viewer.isSameRegionOnly || candidate.isSameRegionOnly
  if (isRegionRequired && viewer.region !== candidate.region) return false

  return isAcceptedBy(viewer, candidate, now) && isAcceptedBy(candidate, viewer, now)
}
