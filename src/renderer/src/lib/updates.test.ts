import { invoke } from '@tauri-apps/api/core'
import { check, type DownloadEvent } from '@tauri-apps/plugin-updater'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/plugin-updater', () => ({ check: vi.fn() }))

const found = () => ({
  version: '2.0.0',
  body: 'Notes',
  download: vi.fn(async (report: (event: DownloadEvent) => void) => {
    report({ event: 'Started', data: { contentLength: 4 } })
    report({ event: 'Progress', data: { chunkLength: 1 } })
  }),
  install: vi.fn(async () => {})
})
type Found = ReturnType<typeof found>
const answer = (update: Found | null) =>
  vi.mocked(check).mockResolvedValueOnce(update as unknown as Awaited<ReturnType<typeof check>>)
const platform = (value: string) => vi.spyOn(navigator, 'platform', 'get').mockReturnValue(value)

describe('updates', () => {
  let updates: typeof import('./updates')
  let portable = false
  const phase = () => updates.useUpdates.getState().phase

  beforeEach(async () => {
    vi.resetModules()
    localStorage.clear()
    vi.mocked(check).mockReset()
    portable = false
    vi.mocked(invoke)
      .mockReset()
      .mockImplementation(async (command) => (command === 'is_portable' ? portable : undefined))
    updates = await import('./updates')
  })
  afterEach(() => vi.restoreAllMocks())

  it('reports the latest version, and errors only for a check the user started', async () => {
    answer(null)
    await updates.checkForUpdates()
    expect(phase()).toBe('latest')
    vi.mocked(check).mockRejectedValue('offline')
    await updates.checkForUpdates(true)
    expect(updates.useUpdates.getState()).toMatchObject({ phase: 'idle', error: null })
    await updates.checkForUpdates()
    expect(updates.useUpdates.getState()).toMatchObject({ phase: 'idle', error: 'offline' })
  })

  it('checks once a day, and never when turned off', async () => {
    const { useAppStore: store } = await import('@renderer/store/useAppStore')
    vi.mocked(check).mockResolvedValue(null)
    const start = async () => {
      updates.installUpdateChecks()()
      await vi.waitFor(() => expect(phase()).not.toBe('checking'))
    }
    store.setState({ autoUpdate: false })
    await start()
    expect(check).not.toHaveBeenCalled()
    store.setState({ autoUpdate: true })
    await start()
    await start()
    expect(check).toHaveBeenCalledTimes(1)
    localStorage.setItem('inkwell.updates.checked', String(Date.now() - 25 * 60 * 60 * 1000))
    await start()
    expect(check).toHaveBeenCalledTimes(2)
  })

  it('downloads only on request and never installs in a portable copy', async () => {
    portable = true
    const update = found()
    answer(update)
    await updates.checkForUpdates(true)
    expect(updates.useUpdates.getState()).toMatchObject({ version: '2.0.0', notes: 'Notes' })
    expect(await updates.downloadUpdate()).toBe(false)
    await updates.finishUpdate()
    expect(update.download).not.toHaveBeenCalled()
    expect(update.install).not.toHaveBeenCalled()
  })

  it('offers the update again after a failed download', async () => {
    const update = found()
    update.download.mockRejectedValueOnce('bad signature')
    answer(update)
    await updates.checkForUpdates()
    expect(await updates.downloadUpdate()).toBe(false)
    expect(updates.useUpdates.getState()).toMatchObject({
      phase: 'available',
      error: 'bad signature'
    })
    expect(await updates.downloadUpdate()).toBe(true)
    expect(updates.useUpdates.getState()).toMatchObject({ phase: 'downloaded', progress: 0.25 })
  })

  it.each(['Win32', 'MacIntel'])('keeps unsaved edits when cancelled on %s', async (os) => {
    platform(os)
    const { useAppStore: store } = await import('@renderer/store/useAppStore')
    const { useConfirm: confirm } = await import('@renderer/store/useConfirm')
    store.getState().loadDoc({ path: '/a.md', name: 'a.md', content: 'a' })
    store.getState().setContent('edited')
    const update = found()
    answer(update)
    await updates.checkForUpdates()
    await updates.downloadUpdate()
    const ask = vi.spyOn(confirm.getState(), 'ask').mockResolvedValue('cancel')
    await updates.finishUpdate()
    expect(update.install).toHaveBeenCalledTimes(os === 'Win32' ? 0 : 1)
    expect(invoke).not.toHaveBeenCalledWith('restart')
    ask.mockResolvedValue('discard')
    await updates.finishUpdate()
    expect(update.install).toHaveBeenCalledTimes(1)
    expect(invoke).toHaveBeenCalledWith('restart')
  })
})
