import { invoke } from '@tauri-apps/api/core'
import { openPath } from '@renderer/lib/docActions'

interface OpenedFile {
  path: string
  error: string | null
}

/**
 * Opens files handed over by the system: a double click, "Open with", or a second launch.
 * The host keeps them until `idle` allows opening, so a busy moment only delays them.
 */
export function createOpenedFiles(idle: () => boolean, onError: (error: unknown) => unknown) {
  let waiting = false
  let running = false

  const resume = async (): Promise<void> => {
    if (running) return
    running = true
    try {
      while (waiting && idle()) {
        waiting = false
        for (const { path, error } of await invoke<OpenedFile[]>('take_opened_files')) {
          try {
            if (error) throw new Error(error)
            await openPath(path)
          } catch (reason) {
            await onError(reason)
          }
        }
      }
    } catch (error) {
      await onError(error)
    } finally {
      running = false
    }
  }

  return {
    resume,
    receive: (): Promise<void> => {
      waiting = true
      return resume()
    }
  }
}
