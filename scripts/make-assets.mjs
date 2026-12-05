import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync, crc32 } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const output = fileURLToPath(new URL('../public/assets/', import.meta.url))
mkdirSync(output, { recursive: true })
const rate = 22050
function wave(name, samples) {
  const outputFile = Buffer.alloc(44 + samples.length * 2)
  outputFile.write('RIFF', 0)
  outputFile.writeUInt32LE(outputFile.length - 8, 4)
  outputFile.write('WAVEfmt ', 8)
  outputFile.writeUInt32LE(16, 16)
  outputFile.writeUInt16LE(1, 20)
  outputFile.writeUInt16LE(1, 22)
  outputFile.writeUInt32LE(rate, 24)
  outputFile.writeUInt32LE(rate * 2, 28)
  outputFile.writeUInt16LE(2, 32)
  outputFile.writeUInt16LE(16, 34)
  outputFile.write('data', 36)
  outputFile.writeUInt32LE(samples.length * 2, 40)
  for (let i = 0; i < samples.length; i++) outputFile.writeInt16LE(Math.round(Math.min(1, Math.max(-1, samples[i])) * 32760), 44 + i * 2)
  writeFileSync(join(output, name + '.wav'), outputFile)
}
const interval = 60 / 94
const bars = [
  [48, 55, 59, 64], [43, 55, 60, 64], [45, 52, 57, 60], [41, 53, 57, 64],
  [48, 55, 60, 67], [47, 55, 59, 62], [45, 52, 60, 64], [41, 53, 57, 60],
  [50, 57, 60, 65], [43, 55, 59, 65], [48, 55, 59, 64], [48, 55, 60, 67],
]
const melody = [
  [72, 71, 67, 64], [69, 67, 64], [72, 76, 74, 72], [69, 65],
  [76, 79, 76, 72], [74, 71, 67], [72, 69, 67, 64], [65, 67, 69],
  [77, 76, 72, 69], [71, 74, 72, 67], [76, 74, 71, 67], [64, 67, 72],
]
const theme = new Float32Array(Math.round(bars.length * 4 * interval * rate))
function note(samples, start, pitch, volume, length, soft = true) {
  const first = Math.round(start * rate), count = Math.round(length * rate)
  const frequency = 440 * 2 ** ((pitch - 69) / 12)
  for (let i = 0; i < count; i++) {
    const t = i / rate, phase = frequency * t * Math.PI * 2
    const decay = Math.min(1, i / (rate * .017)) * Math.exp(-t * (soft ? 3.1 : 5))
    const waveValue = Math.sin(phase) + Math.sin(phase * 2.0008) * .23 * Math.exp(-t * 5) + Math.sin(phase * 3) * .058
    const amplitude = waveValue * decay * volume * Math.min(1, (count - i) / (rate * .10))
    samples[(first + i) % samples.length] += amplitude
    samples[(first + i + Math.floor(rate * .24)) % samples.length] += amplitude * .17
  }
}
for (const [bar, pitches] of bars.entries()) {
  for (const [index, step] of [0, 2, 1, 3, 1, 2, 1, 3].entries()) {
    note(theme, (bar * 4 + index * .5) * interval, pitches[step], step === 0 ? .105 : .062, interval * 2.1)
  }
  for (const [index, pitch] of melody[bar].entries()) {
    const starts = melody[bar].length === 4 ? [0, 1.25, 2, 3] : [.5, 1.5, 2.75]
    note(theme, (bar * 4 + starts[index]) * interval, pitch, .10, interval * 1.8)
  }
}
wave('valley-theme', theme)

const river = new Float32Array(rate * 12)
let seed = 71203, low = 0, mid = 0
for (let i = 0; i < river.length; i++) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  const random = seed / 2147483648 - 1
  low = low * .96 + random * .04
  mid = mid * .8 + random * .2
  const t = i / rate
  river[i] = (mid - low) * (.07 + .027 * Math.sin(t * 2 * Math.PI / 3)) + low * .19
}
for (const start of [1.2, 1.39, 4.82, 5.03, 8.9, 9.05]) {
  const first = Math.round(start * rate)
  for (let i = 0; i < rate * .108; i++) {
    const t = i / rate
    river[first + i] += Math.sin(t * (2950 + t * 3700) * 2 * Math.PI) * .017 * Math.sin(t * Math.PI / .108) ** 3
  }
}
for (let i = 0; i < rate * .045; i++) {
  const factor = i / (rate * .045)
  river[i] *= factor
  river[river.length - 1 - i] *= factor
}
wave('riverbank', river)
const ping = new Float32Array(Math.floor(rate * .32))
note(ping, 0, 84, .14, .20, false)
note(ping, .038, 88, .095, .22, false)
wave('step-note', ping)

const size = 24, pixels = Buffer.alloc(size * (size * 3 + 1))
function block(color, x, y, w, h) {
  const rgb = Buffer.from(color, 'hex')
  for (let row = y; row < y + h; row++) for (let column = x; column < x + w; column++) rgb.copy(pixels, row * (size * 3 + 1) + 1 + column * 3)
}
block('2e513e', 0, 0, 24, 24)
block('3a624c', 1, 1, 22, 22)
block('436950', 2, 2, 20, 16)
block('e2bf78', 14, 4, 4, 4)
block('e2bf78', 13, 5, 6, 2)
block('719175', 3, 15, 18, 4)
block('91a47a', 3, 18, 18, 2)
block('3a624c', 4, 20, 16, 1)
function fir(x, y, tint, shade) {
  block('aa8763', x, y + 11, 2, 3)
  for (let i = 0; i < 4; i++) block(i < 2 ? tint : shade, x - i, y + 3 + i, 2 + i * 2, 1)
  for (let i = 0; i < 5; i++) block(i < 2 ? tint : shade, x - i, y + 7 + i, 2 + i * 2, 1)
  block(tint, x, y + 1, 2, 4)
}
fir(8, 3, 'e5d7a2', 'b7c38f')
fir(16, 7, 'c4cc9c', '9aaf85')
const header = Buffer.alloc(13)
header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 2
function chunk(type, data) {
  const code = Buffer.from(type), typed = Buffer.concat([code, data])
  const size = Buffer.alloc(4), checksum = Buffer.alloc(4)
  size.writeUInt32BE(data.length)
  checksum.writeUInt32BE(crc32(typed))
  return Buffer.concat([size, typed, checksum])
}
writeFileSync(join(output, 'valley.png'), Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0)),
]))

