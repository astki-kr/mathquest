import { describe, expect, it } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const PUBLIC = resolve(__dirname, '../public')

/** Reads just enough of a PNG to get width, height and colour type. */
function pngInfo(path: string) {
  const buf = readFileSync(path)
  const idx = buf.indexOf('IHDR')
  const width = buf.readUInt32BE(idx + 4)
  const height = buf.readUInt32BE(idx + 8)
  const colorType = buf.readUInt8(idx + 13)
  return { width, height, colorType }
}

describe('apple-touch-icon', () => {
  it('has no alpha channel', () => {
    // iOS renders any transparency in this specific icon as solid black,
    // since it applies its own corner rounding and shadow on top — a PNG
    // with an alpha channel here regresses straight back to black corners,
    // which is exactly what made the home-screen icon look broken.
    const { colorType } = pngInfo(resolve(PUBLIC, 'apple-touch-icon.png'))
    // 2 = truecolour (RGB, no alpha). 6 = truecolour+alpha — must not be this.
    expect(colorType).toBe(2)
  })

  it('is the standard 180x180 size', () => {
    const { width, height } = pngInfo(resolve(PUBLIC, 'apple-touch-icon.png'))
    expect(width).toBe(180)
    expect(height).toBe(180)
  })
})

describe('apple-touch-startup-image', () => {
  const sizes = [
    [750, 1334],
    [1170, 2532],
    [1179, 2556],
    [1284, 2778],
    [1536, 2048],
    [1620, 2160],
    [1668, 2388],
    [2048, 2732],
  ]

  it('every splash screen referenced in index.html actually exists at the right size', () => {
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8')
    for (const [w, h] of sizes) {
      const file = `splash-${w}x${h}.png`
      expect(html.includes(file), `index.html should reference ${file}`).toBe(true)
      const path = resolve(PUBLIC, file)
      expect(existsSync(path), `${file} should exist in public/`).toBe(true)
      const info = pngInfo(path)
      expect(info.width, file).toBe(w)
      expect(info.height, file).toBe(h)
    }
  })

  it('every apple-touch-startup-image link has a matching portrait media query', () => {
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8')
    const links = [...html.matchAll(/<link rel="apple-touch-startup-image"[^>]*>/g)]
    expect(links.length).toBe(sizes.length)
    for (const [tag] of links) {
      expect(tag).toMatch(/device-width:\s*\d+px/)
      expect(tag).toMatch(/device-height:\s*\d+px/)
      expect(tag).toMatch(/-webkit-device-pixel-ratio:\s*\d+/)
      expect(tag).toMatch(/orientation:\s*portrait/)
    }
  })
})
