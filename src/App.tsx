import { useEffect, useRef, useState } from 'react';
import { ControlsOverlay } from './components/ControlsOverlay';
import { GameHud } from './components/GameHud';
import { HangarOverlay } from './components/HangarOverlay';
import { MissionsOverlay } from './components/MissionsOverlay';
import { TitleOverlay } from './components/TitleOverlay';
import { RANGER_MAP } from './game/data/rangers';
import { GameEngine } from './game/GameEngine';
import { SaveManager } from './game/save/SaveManager';
import type { GameScreen, HudSnapshot, RangerId, SaveData, TransformationTier } from './game/types';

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
    return () => {
      game.dispose();
      engineRef.current = null;
    };
  }, []);

  const activeRangerId: RangerId = hud?.activeRangerId ?? saveData.selectedRanger;
  const activeTier: TransformationTier = hud?.tier ?? 1;
  const ranger = RANGER_MAP[activeRangerId];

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
          '--ranger-accent': ranger.primaryColor === '#272c36' ? '#64748b' : ranger.primaryColor,
          '--ranger-glow': ranger.emissiveColor,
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
          activeRangerId={activeRangerId}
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
          activeRangerId={activeRangerId}
          activeTier={activeTier}
          saveData={saveData}
          onSelectRanger={(id) => {
            engineRef.current?.selectRanger(id);
            setSaveData(SaveManager.load());
          }}
          onPreviewTier={(tier) => engineRef.current?.previewTier(tier)}
          onPurchaseUpgrade={(key) => {
            const { data, ok } = SaveManager.purchaseUpgrade(key);
            if (ok) setSaveData(data);
          }}
          onBack={() => navigate('title')}
          onDeploy={() => handleStartLevel(saveData.unlockedLevel)}
        />
      )}

      {screen === 'missions' && (
        <MissionsOverlay
          saveData={saveData}
          onStartLevel={handleStartLevel}
          onBack={() => navigate('title')}
        />
      )}

      {screen === 'controls' && <ControlsOverlay onBack={() => navigate('title')} />}

      {screen === 'playing' && hud && (
        <GameHud
          hud={hud}
          onAction={(action) => engineRef.current?.triggerAction(action)}
          onSwitchRanger={(id) => {
            const slot = RANGER_MAP[id].slot;
            window.dispatchEvent(new KeyboardEvent('keydown', { code: `Digit${slot}` }));
          }}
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
