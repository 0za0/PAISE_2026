import { Achievements } from './components/Achievements';
import { DebtPanel } from './components/DebtPanel';
import { Editor } from './components/Editor';
import { GeneratorShop } from './components/GeneratorShop';
import { NoticeDialog } from './components/NoticeDialog';
import { ResourceBar } from './components/ResourceBar';
import { StatusBar } from './components/StatusBar';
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
      <StatusBar
        state={state}
        saveStatus={game.saveStatus}
        storageAvailable={game.storageAvailable}
        onSave={game.save}
        onReset={handleReset}
      />
      <AchievementToasts unlocked={state.achievements} />
      {game.notice && <NoticeDialog notice={game.notice} onClose={game.dismissNotice} />}
    </div>
  );
}
