import { invoke } from '@tauri-apps/api/core'
import { check, type Update } from '@tauri-apps/plugin-updater'
import { create } from 'zustand'
import { useAppStore } from '@renderer/store/useAppStore'
import { guardAllUnsaved } from './docActions'

type Phase =
  | 'idle'
  | 'checking'
  | 'latest'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'installed'

interface UpdateState {
  phase: Phase
  version: string
  notes: string
  /** Downloaded share from 0 to 1, or null when the server does not report the size. */
  progress: number | null
  error: string | null
  portable: boolean
  dismissed: boolean
}

export const useUpdates = create<UpdateState>(() => ({
  phase: 'idle',
  version: '',
  notes: '',
  progress: null,
  error: null,
  portable: false,
  dismissed: false
}))

export const releaseUrl = (version: string) =>
  `https://github.com/kainpl/inkwell/releases/tag/v${version}`
export const dismissUpdate = () => useUpdates.setState({ dismissed: true })

const checkedKey = 'inkwell.updates.checked'
const day = 24 * 60 * 60 * 1000
let update: Update | null = null

/** A background check keeps quiet about failures, such as a missing connection. */
export async function checkForUpdates(background = false): Promise<void> {
  if (!['idle', 'latest', 'available'].includes(useUpdates.getState().phase)) return
  useUpdates.setState({ phase: 'checking', error: null })
  try {
    const found = await check({ timeout: 30_000 })
    const portable = !!found && (await invoke<boolean>('is_portable'))
    localStorage.setItem(checkedKey, String(Date.now()))
    update = found
    useUpdates.setState(
      found
        ? {
            phase: 'available',
            version: found.version,
            notes: found.body ?? '',
            portable,
            dismissed: false
          }
        : { phase: 'latest' }
    )
  } catch (error) {
    useUpdates.setState({
      phase: update ? 'available' : 'idle',
      error: background ? null : String(error)
    })
  }
}

export function installUpdateChecks(): () => void {
  const checkWhenDue = () => {
    const elapsed = Date.now() - Number(localStorage.getItem(checkedKey))
    // A negative value means that the clock was moved back.
    if (useAppStore.getState().autoUpdate && (elapsed < 0 || elapsed >= day))
      void checkForUpdates(true)
  }
  checkWhenDue()
  const timer = setInterval(checkWhenDue, 60 * 60 * 1000)
  return () => clearInterval(timer)
}

/** Resolves to true when a verified package is ready for `finishUpdate`. */
export async function downloadUpdate(): Promise<boolean> {
  const { phase, portable } = useUpdates.getState()
  if (phase === 'downloaded' || phase === 'installed') return true
  if (phase !== 'available' || !update || portable) return false
  useUpdates.setState({ phase: 'downloading', progress: null, error: null, dismissed: false })
  let total = 0
  let received = 0
  try {
    await update.download((event) => {
      if (event.event === 'Started') total = event.data.contentLength ?? 0
      if (event.event !== 'Progress' || !total) return
      received += event.data.chunkLength
      useUpdates.setState({ progress: Math.min(1, received / total) })
    })
    useUpdates.setState({ phase: 'downloaded' })
    return true
  } catch (error) {
    useUpdates.setState({ phase: 'available', error: String(error) })
    return false
  }
}

/** Installs the downloaded package and restarts, unless the user keeps unsaved edits. */
export async function finishUpdate(): Promise<void> {
  // The Windows installer closes the app, so ask before it starts. Elsewhere the editor
  // stays usable during installation, so ask before the restart.
  const installerExits = navigator.platform.startsWith('Win')
  try {
    if (useUpdates.getState().phase === 'downloaded' && update) {
      if (installerExits && !(await guardAllUnsaved())) return
      useUpdates.setState({ phase: 'installing', error: null })
      await update.install()
      useUpdates.setState({ phase: 'installed' })
    }
    if (useUpdates.getState().phase !== 'installed') return
    if (!installerExits && !(await guardAllUnsaved())) return
    await invoke('restart')
  } catch (error) {
    const { phase } = useUpdates.getState()
    useUpdates.setState({
      phase: phase === 'installing' ? 'downloaded' : phase,
      error: String(error)
    })
  }
}
