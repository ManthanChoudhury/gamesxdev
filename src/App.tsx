import { useEffect, useRef, useState } from 'react';
import { ControlsOverlay } from './components/ControlsOverlay';
import { GameHud } from './components/GameHud';
import { HangarOverlay } from './components/HangarOverlay';
import { MissionsOverlay } from './components/MissionsOverlay';
import { TitleOverlay } from './components/TitleOverlay';
import { GameEngine } from './game/GameEngine';
import { SaveManager } from './game/save/SaveManager';
import { ARMOR_TRIMS, type ArmorTrimId, type GameScreen, type HudSnapshot, type SaveData, type TransformationTier } from './game/types';
import type { DifficultyId } from './game/progression/DifficultyManager';

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [screen, setScreen] = useState<GameScreen>('title');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [saveData, setSaveData] = useState<SaveData>(() => SaveManager.load());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new GameEngine(canvas, (snapshot) => {
      setHud(snapshot);
      if (snapshot.phase === 'victory') {
        setSaveData(SaveManager.load());
      }
    });
    engineRef.current = game;

    // Browser QA only: expose a read-only handle in Vite development mode so
    // Playwright can verify actual Babylon scene/model/animation state.
    type QaWindow = Window & {
      __RISE_OF_THE_ZORDS_QA__?: { getGame: () => GameEngine };
    };
    const qaWindow = window as QaWindow;
    if (import.meta.env.DEV) {
      qaWindow.__RISE_OF_THE_ZORDS_QA__ = { getGame: () => game };
    }

    return () => {
      if (qaWindow.__RISE_OF_THE_ZORDS_QA__?.getGame() === game) {
        delete qaWindow.__RISE_OF_THE_ZORDS_QA__;
      }
      game.dispose();
      engineRef.current = null;
    };
  }, []);

  const activeTier: TransformationTier = hud?.tier ?? 1;
  const activeTrim: ArmorTrimId = hud?.armorTrim ?? saveData.armorTrim;
  const trimSpec = ARMOR_TRIMS[activeTrim];

  const navigate = (next: GameScreen) => {
    setScreen(next);
    engineRef.current?.setScreen(next);
    setSaveData(SaveManager.load());
  };

  const handleStartLevel = (levelNumber: number) => {
    setScreen('playing');
    engineRef.current?.startLevel(levelNumber);
  };

  return (
    <div
      className="app-shell"
      style={
        {
          '--ranger-accent': '#e02424',
          '--ranger-glow': trimSpec.accent,
        } as React.CSSProperties
      }
    >
      <canvas ref={canvasRef} className="game-canvas" id="game-canvas" />

      {hud?.heroLoading && (
        <div
          id="hero-loading-badge"
          className="panel font-display"
          style={{
            position: 'absolute',
            left: '50%',
            bottom: '5.5rem',
            transform: 'translateX(-50%)',
            padding: '0.45rem 1.1rem',
            fontSize: '0.72rem',
            letterSpacing: '0.18em',
            color: '#fbbf24',
            pointerEvents: 'none',
            zIndex: 20,
          }}
        >
          LOADING RED RANGER 3D ASSET...
        </div>
      )}

      {screen === 'title' && (
        <TitleOverlay
          armorTrim={activeTrim}
          unlockedLevel={saveData.unlockedLevel}
          muted={hud?.muted ?? saveData.muted}
          onPlay={() => handleStartLevel(saveData.unlockedLevel)}
          onOpenHangar={() => navigate('hangar')}
          onOpenMissions={() => navigate('missions')}
          onOpenControls={() => navigate('controls')}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {screen === 'hangar' && (
        <HangarOverlay
          activeTier={activeTier}
          saveData={saveData}
          onSelectTrim={(trim) => {
            engineRef.current?.setArmorTrim(trim);
            setSaveData(SaveManager.load());
          }}
          onPreviewTier={(tier) => engineRef.current?.previewTier(tier)}
          onPurchaseUpgrade={(key) => {
            const { data, ok } = SaveManager.purchaseUpgrade(key);
            if (ok) {
              setSaveData(data);
              engineRef.current?.refreshHeroStats();
            }
          }}
          onBack={() => navigate('title')}
          onDeploy={() => handleStartLevel(saveData.unlockedLevel)}
        />
      )}

      {screen === 'missions' && (
        <MissionsOverlay
          saveData={saveData}
          difficulty={saveData.difficulty}
          onDifficultyChange={(difficulty: DifficultyId) => setSaveData(SaveManager.setDifficulty(difficulty))}
          onStartLevel={handleStartLevel}
          onBack={() => navigate('title')}
        />
      )}

      {screen === 'controls' && <ControlsOverlay onBack={() => navigate('title')} />}

      {screen === 'playing' && hud && (
        <GameHud
          hud={hud}
          onAction={(action) => engineRef.current?.triggerAction(action)}
          onSetQuality={(q) => engineRef.current?.setGraphicsQuality(q)}
          onPause={() => engineRef.current?.pauseGame()}
          onResume={() => engineRef.current?.resumeGame()}
          onRetry={() => handleStartLevel(hud.levelNumber)}
          onNextLevel={(lvl) => handleStartLevel(lvl)}
          onExitToMenu={() => navigate('title')}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}
    </div>
  );
}

export default App;
