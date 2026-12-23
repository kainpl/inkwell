import { useEffect, useState } from 'react'
import { getVersion } from '@tauri-apps/api/app'
import { useTranslate } from '@renderer/lib/i18n'
import { checkForUpdates, useUpdates } from '@renderer/lib/updates'
import UpdateStatus from './UpdateStatus'

export default function UpdateSettings({ onUpdate }: { onUpdate: () => void }) {
  const t = useTranslate()
  const phase = useUpdates((s) => s.phase)
  const [version, setVersion] = useState('')
  useEffect(() => {
    void getVersion().then(setVersion, console.error)
  }, [])
  return (
    <>
      <p>
        {t('Inkwell contacts GitHub once a day to look for a new version. It sends no documents.')}
      </p>
      <div className="pref-row">
        <span>
          {t('Installed version')} {version}
        </span>
        {['idle', 'checking', 'latest', 'available'].includes(phase) && (
          <button
            className="shrink-0 text-accent"
            disabled={phase === 'checking'}
            onClick={() => void checkForUpdates()}
          >
            {t('Check for updates')}
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
        <UpdateStatus onUpdate={onUpdate} />
      </div>
    </>
  )
}
