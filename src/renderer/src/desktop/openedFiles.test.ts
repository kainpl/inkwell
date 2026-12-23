import { invoke } from '@tauri-apps/api/core'
import { activeTab, useAppStore } from '@renderer/store/useAppStore'
import { createOpenedFiles } from './openedFiles'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

const file = (path: string, error: string | null = null) => ({ path, error })
const paths = () => useAppStore.getState().tabs.map((tab) => tab.doc.path)

describe('files opened from the system', () => {
  beforeEach(() => {
    useAppStore.setState(useAppStore.getInitialState())
    vi.mocked(invoke).mockReset().mockResolvedValue([])
    window.api = {
      readFile: vi.fn(async (path: string) => ({ path, name: path.slice(1), content: path }))
    } as unknown as typeof window.api
  })

  it('replaces the welcome document and selects a file that is already open', async () => {
    vi.mocked(invoke)
      .mockResolvedValueOnce([file('/a.md'), file('/b.md')])
      .mockResolvedValueOnce([file('/a.md')])
    const opened = createOpenedFiles(() => true, vi.fn())
    await opened.receive()
    expect(paths()).toEqual(['/a.md', '/b.md'])
    await opened.receive()
    expect(paths()).toEqual(['/a.md', '/b.md'])
    expect(activeTab(useAppStore.getState()).doc.path).toBe('/a.md')
  })

  it('leaves files with the host until the editor is idle', async () => {
    let idle = false
    vi.mocked(invoke).mockResolvedValueOnce([file('/a.md')])
    const opened = createOpenedFiles(() => idle, vi.fn())
    await opened.receive()
    expect(invoke).not.toHaveBeenCalled()
    idle = true
    await opened.resume()
    expect(paths()).toEqual(['/a.md'])
    await opened.resume()
    expect(invoke).toHaveBeenCalledTimes(1)
  })

  it('collects files that arrive while others are opening', async () => {
    const opened = createOpenedFiles(() => true, vi.fn())
    vi.mocked(invoke)
      .mockImplementationOnce(async () => {
        void opened.receive()
        return [file('/a.md')]
      })
      .mockResolvedValueOnce([file('/b.md')])
    await opened.receive()
    expect(paths()).toEqual(['/a.md', '/b.md'])
  })

  it('reports a file that cannot be opened and continues with the rest', async () => {
    const onError = vi.fn()
    vi.mocked(invoke).mockResolvedValueOnce([file('/gone.md', 'Not found'), file('/b.md')])
    await createOpenedFiles(() => true, onError).receive()
    expect(onError.mock.calls).toEqual([[new Error('Not found')]])
    expect(paths()).toEqual(['/b.md'])
  })
})
