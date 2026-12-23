import { useTranslate } from '@renderer/lib/i18n'
import { dismissUpdate, useUpdates } from '@renderer/lib/updates'
import UpdateStatus from './UpdateStatus'

export default function UpdateNotice({ onUpdate }: { onUpdate: () => void }) {
  const t = useTranslate()
  const { phase, notes, dismissed } = useUpdates()
  if (dismissed || ['idle', 'checking', 'latest'].includes(phase)) return null
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-chrome px-3 py-2 text-sm">
      <UpdateStatus onUpdate={onUpdate} />
      {phase !== 'downloading' && phase !== 'installing' && (
        <button className="ml-auto rounded px-2 py-1 hover:bg-ink/5" onClick={dismissUpdate}>
          {t('Later')}
        </button>
      )}
      {phase === 'available' && notes && <p className="w-full text-muted">{notes}</p>}
    </div>
  )
}
