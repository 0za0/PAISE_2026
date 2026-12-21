import { Coffee, HardDrive, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { SAVE } from '../game/config';
import { formatDuration, formatNumber } from '../game/format';
import type { Notice } from '../game/useGame';
import { accent } from './theme';

export function NoticeDialog({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  let icon: ReactNode;
  let color: string;
  let title: string;
  let body: ReactNode;
  switch (notice.kind) {
    case 'offline': {
      const { report } = notice;
      const capped = report.elapsedMs > report.creditedMs;
      icon = <Coffee size={22} />;
      color = '#4ade80';
      title = 'Willkommen zurück!';
      body = (
        <>
          <p>Du warst {formatDuration(report.elapsedMs)} weg. Dein Team hat weitergearbeitet:</p>
          <div className="dialog-highlight">
            <span className="dialog-amount">+{formatNumber(report.earned)}</span>
            <span className="dialog-unit">Tokens</span>
          </div>
          {capped && (
            <p className="dialog-note">
              Offline-Fortschritt wird für höchstens {formatDuration(SAVE.offlineCapMs)} gutgeschrieben.
            </p>
          )}
        </>
      );
      break;
    }
    case 'corrupt':
      icon = <TriangleAlert size={22} />;
      color = '#fb923c';
      title = 'Spielstand konnte nicht geladen werden';
      body = (
        <>
          <p>{notice.reason}</p>
          <p className="dialog-note">
            Es wurde ein neues Spiel gestartet. Der alte Spielstand wurde als Sicherung im Browser behalten.
          </p>
        </>
      );
      break;
    case 'storage-unavailable':
      icon = <HardDrive size={22} />;
      color = '#facc15';
      title = 'Speichern nicht möglich';
      body = (
        <p>
          Dein Browser erlaubt keinen lokalen Speicher (z. B. im privaten Modus). Du kannst spielen, aber der
          Fortschritt geht beim Schließen verloren.
        </p>
      );
      break;
  }

  return (
    <dialog ref={ref} className="dialog" style={accent(color)} onClose={onClose} aria-labelledby="notice-title">
      <span className="dialog-icon" aria-hidden>
        {icon}
      </span>
      <h2 id="notice-title">{title}</h2>
      {body}
      <button type="button" className="btn-primary" autoFocus onClick={() => ref.current?.close()}>
        Weiter coden
      </button>
    </dialog>
  );
}
