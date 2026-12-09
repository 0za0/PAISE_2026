import { Achievements } from './components/Achievements';
import { DebtPanel } from './components/DebtPanel';
import { Editor } from './components/Editor';
import { GeneratorShop } from './components/GeneratorShop';
import { NoticeDialog } from './components/NoticeDialog';
import { ResourceBar } from './components/ResourceBar';
import { AchievementToasts } from './components/Toasts';
import { UpgradeShop } from './components/UpgradeShop';
import { clickPower } from './game/engine';
import { useGame } from './game/useGame';

export function App() {
  const game = useGame();
  const { state } = game;

  const handleReset = () => {
    if (window.confirm('Spielstand wirklich löschen? Das kann nicht rückgängig gemacht werden.')) game.reset();
  };

  return (
    <div className="app">
      <ResourceBar state={state} />
      <main className="layout">
        <div className="area-editor">
          <Editor clicks={state.stats.clicks} power={clickPower(state)} onWrite={game.click} />
        </div>
        <div className="area-shop column">
          <UpgradeShop state={state} onBuy={game.buyUpgrade} />
          <GeneratorShop state={state} onBuy={game.buyGenerator} />
        </div>
        <div className="area-debt">
          <DebtPanel state={state} onRefactor={game.startRefactor} />
        </div>
        <div className="area-achievements">
          <Achievements state={state} />
        </div>
      </main>
      <footer className="status-bar">
        <span>
          {!game.storageAvailable
            ? '⚠ Speichern nicht verfügbar'
            : game.saveStatus === null
              ? 'Autosave alle 10 s'
              : game.saveStatus.ok
                ? `Gespeichert ${new Date(game.saveStatus.at).toLocaleTimeString('de-DE')}`
                : '⚠ Speichern fehlgeschlagen'}
        </span>
        <span className="status-actions">
          <button type="button" className="link-btn" onClick={game.save} disabled={!game.storageAvailable}>
            Jetzt speichern
          </button>
          <button type="button" className="link-btn link-danger" onClick={handleReset}>
            Spielstand zurücksetzen
          </button>
        </span>
      </footer>
      <AchievementToasts unlocked={state.achievements} />
      {game.notice && <NoticeDialog notice={game.notice} onClose={game.dismissNotice} />}
    </div>
  );
}
