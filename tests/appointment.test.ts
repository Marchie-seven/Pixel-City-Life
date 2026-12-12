import { expect, it } from 'vitest'
import { appointment } from '../src/game/art/appointment'

it('stops before dispatch and carries one envelope from the clerk to the receiving hand', () => {
  const stop = appointment(3010)
  expect(stop.x + 22).toBeLessThan(211)
  for (const fps of [15, 30, 60, 144]) {
    for (let frame = 0; frame * 1000 / fps < 6860; frame++) {
      const time = frame * 1000 / fps
      const pose = appointment(time)
      if (time >= 3010) expect(pose.x).toBe(stop.x)
      if (time <= 4110) {
        expect(pose.letterX).toBe(pose.giveX)
        expect(pose.letterY).toBe(pose.giveY)
      }
      if (time >= 5000) {
        expect(pose.letterX).toBe(pose.handX)
        expect(pose.letterY).toBe(pose.handY)
      }
    }
  }
  expect(appointment(5000).reach).toBe(1)
  expect(appointment(6860).stow).toBe(1)
})
