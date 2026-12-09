import { useEffect, useRef, type ReactNode } from 'react';
import { SAVE } from '../game/config';
import { formatDuration, formatNumber } from '../game/format';
import type { Notice } from '../game/useGame';

export function NoticeDialog({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  let title: string;
  let body: ReactNode;
  switch (notice.kind) {
    case 'offline': {
      const { report } = notice;
      const capped = report.elapsedMs > report.creditedMs;
      title = 'Willkommen zurück!';
      body = (
        <>
          <p>
            Du warst {formatDuration(report.elapsedMs)} weg. Dein Team hat in der Zeit{' '}
            <strong className="highlight">{formatNumber(report.earned)} Tokens</strong> verdient.
          </p>
          {capped && (
            <p className="muted small">
              Offline-Fortschritt wird für höchstens {formatDuration(SAVE.offlineCapMs)} gutgeschrieben.
            </p>
          )}
        </>
      );
      break;
    }
    case 'corrupt':
      title = 'Spielstand konnte nicht geladen werden';
      body = (
        <>
          <p>{notice.reason}</p>
          <p className="muted small">
            Es wurde ein neues Spiel gestartet. Der alte Spielstand wurde als Sicherung im Browser behalten.
          </p>
        </>
      );
      break;
    case 'storage-unavailable':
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
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="notice-title">
      <h2 id="notice-title">{title}</h2>
      {body}
      <button type="button" className="btn btn-primary" autoFocus onClick={() => ref.current?.close()}>
        Weiter coden
      </button>
    </dialog>
  );
}
