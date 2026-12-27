import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { Heatmap } from './Heatmap'

describe('Heatmap', () => {
  it('renders one cell per day, using explicit grid columns rather than auto-flow', () => {
    const { container } = render(<Heatmap counts={{}} days={30} />)
    const grid = container.firstElementChild as HTMLElement
    expect(grid.children).toHaveLength(30)
    // The specific fix: an explicit column count, not grid-auto-flow with
    // implicit auto-sized tracks — the pattern that collapsed to one visible
    // cell in practice.
    expect(grid.style.gridTemplateColumns).toMatch(/^repeat\(\d+,/)
    expect(grid.style.gridAutoFlow).toBe('')
  })

  it('scales the column count for a longer history without changing the pattern', () => {
    const { container } = render(<Heatmap counts={{}} days={90} />)
    const grid = container.firstElementChild as HTMLElement
    expect(grid.children).toHaveLength(90)
    expect(grid.style.gridTemplateColumns).toMatch(/^repeat\(\d+,/)
  })

  it('colours a day with activity and leaves an empty day the quiet background, never red', () => {
    const today = new Date().toISOString().slice(0, 10)
    const { container } = render(<Heatmap counts={{ [today]: 5 }} days={30} />)
    const grid = container.firstElementChild as HTMLElement
    const colors = Array.from(grid.children).map((c) => (c as HTMLElement).style.backgroundColor)
    expect(colors.some((c) => c.includes('74, 222, 128'))).toBe(true)
    for (const c of colors) expect(c).not.toMatch(/rgba?\(2[0-9]{2}, 0/) // no red-dominant fill
  })
})
