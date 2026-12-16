import { useEffect } from 'react';
import { Bell, Check, Download, Gift, RefreshCw } from 'lucide-react';
import { t } from '../i18n';
import { appBuild, features } from '../platform/edition';
import { recordEditionNoticeShown } from '../core/editionNotice';
import { DialogShell } from './DialogShell';

export const EditionNoticeDialog = ({ onAcknowledge, onBackup, onOpenAcknowledgements, onOpenUpdates }: {
  onAcknowledge: () => void;
  onBackup: () => void;
  onOpenAcknowledgements: () => void;
  onOpenUpdates?: () => void;
}) => {
  useEffect(() => { recordEditionNoticeShown(); }, []);
  const sections = [
    { key: 'weather', emoji: '🌦️', tone: 'blue', paragraphs: ['weatherAdvice'] },
    { key: 'home', emoji: '🏡', tone: 'amber', paragraphs: ['homeAdvice'] },
    { key: 'fishing', emoji: '🎣', tone: 'purple', paragraphs: ['fishingAdvice'] },
    { key: 'orchard', emoji: '🍎', tone: 'green', paragraphs: ['orchardAdvice'] },
    { key: 'interface', emoji: '🖼️', tone: 'amber', paragraphs: ['interfaceAdvice'] },
    { key: 'previous', emoji: '📌', tone: 'green', paragraphs: ['previousAdvice'] },
    { key: 'backup', emoji: '💾', tone: 'blue', paragraphs: ['releaseNotes.saveAdvice', 'releaseNotes.formatTimeline', features.cloudSave ? 'downloadFallback' : 'localBackupAdvice'] },
  ];
  return <DialogShell className="edition-notice" labelId="edition-notice-title" onClose={onAcknowledge}>
    <header className="edition-notice__header">
      <span className="dialog-title-icon"><Bell size={23} aria-hidden="true" /></span>
      <div><h2 id="edition-notice-title">{t('ui.editionNotice.title', { version: appBuild.version })}</h2><p>v{appBuild.version} · {t('ui.editionNotice.releaseNotes.subtitle')}</p></div>
    </header>
    <div className="edition-notice__body">
      {sections.map(({ key, emoji, tone, paragraphs }) => <section className={`edition-notice__section edition-notice__section--${key}`} data-tone={tone} key={key}>
        <span className="edition-notice__emoji" aria-hidden="true">{emoji}</span>
        <div><h3>{t(`ui.editionNotice.${key === 'backup' ? '' : 'releaseNotes.'}${key}Title`)}</h3>
          {paragraphs.map((paragraph) => <p className={paragraph === 'releaseNotes.formatTimeline' ? 'edition-notice__highlight' : undefined} key={paragraph}>{t(`ui.editionNotice.${key === 'backup' ? '' : 'releaseNotes.'}${paragraph}`)}</p>)}
          {key === 'backup' && onOpenUpdates && <button type="button" className="text-button edition-notice__update-link" onClick={onOpenUpdates}><RefreshCw size={16} />{t('ui.editionNotice.openUpdates')}</button>}
        </div>
      </section>)}
      <p className="edition-notice__closing">{t('ui.editionNotice.releaseNotes.closing')}</p>
      <button type="button" className="text-button edition-notice__update-link" onClick={onOpenAcknowledgements}><Gift size={16} />{t('ui.editionNotice.openAcknowledgements')}</button>
    </div>
    <footer className="edition-notice__footer save-actions">
      <button type="button" className="secondary-button save-action" onClick={onAcknowledge}><Check size={18} />{t('ui.editionNotice.acknowledge')}</button>
      <button type="button" className="primary-button save-action" onClick={onBackup}><Download size={18} />{t('ui.editionNotice.backup')}</button>
    </footer>
  </DialogShell>;
};
