import { openUrl } from '@tauri-apps/plugin-opener'
import { useTranslate } from '@renderer/lib/i18n'
import { releaseUrl, useUpdates } from '@renderer/lib/updates'

/** Progress text and the next action, shared by the notice and the settings page. */
export default function UpdateStatus({ onUpdate }: { onUpdate: () => void }) {
  const t = useTranslate()
  const { phase, version, progress, error, portable } = useUpdates()
  const openRelease = () =>
    void openUrl(releaseUrl(version)).catch((reason) =>
      useUpdates.setState({ error: String(reason) })
    )
  const link = 'rounded px-2 py-1 text-accent hover:bg-ink/5'
  const messages: Partial<Record<typeof phase, string>> = {
    checking: t('Checking for updates…'),
    latest: t('You have the latest version.'),
    available: `${t('New version available:')} ${version}`,
    downloading:
      t('Downloading the update…') + (progress === null ? '' : ` ${Math.floor(progress * 100)}%`),
    downloaded: t('The update is ready to install.'),
    installing: t('Installing the update…'),
    installed: t('Restart Inkwell to finish the update.')
  }
  return (
    <>
      <span role="status">{messages[phase]}</span>
      {error && (
        <span role="alert" className="[overflow-wrap:anywhere]">
          {t('Update failed:')} {error}
        </span>
      )}
      {phase === 'available' && !portable && (
        <button className={link} onClick={onUpdate}>
          {t('Update')}
        </button>
      )}
      {(phase === 'downloaded' || phase === 'installed') && (
        <button className={link} onClick={onUpdate}>
          {t(phase === 'downloaded' ? 'Install and restart' : 'Restart')}
        </button>
      )}
      {phase === 'available' && (
        <button className={link} onClick={openRelease}>
          {t(portable ? 'Open the download page' : "What's new")}
        </button>
      )}
    </>
  )
}
