// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { clearInstalledFlag, hadPreviousInstall, markInstalled } from './backup'

async function resetInstallDb() {
  await clearInstalledFlag()
}

describe('the install flag', () => {
  beforeEach(resetInstallDb)
  afterEach(resetInstallDb)

  it('reports no previous install before markInstalled has ever run', async () => {
    expect(await hadPreviousInstall()).toBe(false)
  })

  it('reports a previous install once markInstalled has run', async () => {
    await markInstalled()
    expect(await hadPreviousInstall()).toBe(true)
  })

  it('clearInstalledFlag removes it, so hadPreviousInstall reports false again', async () => {
    await markInstalled()
    expect(await hadPreviousInstall()).toBe(true)
    await clearInstalledFlag()
    expect(await hadPreviousInstall()).toBe(false)
  })

  it('clearing when nothing was ever set does not throw', async () => {
    await expect(clearInstalledFlag()).resolves.toBeUndefined()
  })
})
