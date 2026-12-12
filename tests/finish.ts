import { expect } from 'vitest'
import type { Valley } from '../src/game/engine'
import { advanceConstruction } from '../src/game/systems/construction'

// Supply labor explicitly in fixtures that exercise post-completion behavior.
export function finish(valley: Valley, site = valley.state.buildings.at(-1)!) {
  expect(site.construction).toBeDefined()
  expect(advanceConstruction(valley.state, site, site.construction!.required)).toBe('complete')
  valley.refresh()
  valley.residents.rebuild()
}
