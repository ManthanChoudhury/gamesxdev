import { useState } from 'react';
import { ArrowLeft, Lock, Play, Star, Zap, Crown } from 'lucide-react';
import { CAMPAIGN_LEVELS, WORLDS } from '../game/data/campaign';
import type { SaveData, WorldId } from '../game/types';

interface MissionsOverlayProps {
  saveData: SaveData;
  onStartLevel: (level: number) => void;
  onBack: () => void;
}

export function MissionsOverlay({ saveData, onStartLevel, onBack }: MissionsOverlayProps) {
  const [selectedWorld, setSelectedWorld] = useState<WorldId>('earth');
  const world = WORLDS.find((w) => w.id === selectedWorld)!;
  const levels = CAMPAIGN_LEVELS.filter((l) => l.worldId === selectedWorld);

  return (
    <div className="overlay-layer interactive">
      <div className="missions-shell">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <button id="btn-missions-back" className="btn-secondary" onClick={onBack}>
              <ArrowLeft size={16} /> Back
            </button>
            <div>
              <div className="eyebrow">30-Level Red Ranger Campaign</div>
              <h2 className="font-display" style={{ fontSize: '1.55rem', fontWeight: 900, letterSpacing: '0.08em' }}>
                WORLD &amp; MISSION SELECT
              </h2>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              id="btn-quick-boss"
              className="btn-primary"
              onClick={() => onStartLevel(5)}
              style={{ background: 'linear-gradient(135deg, #d97706, #b45309)' }}
            >
              <Crown size={15} /> Boss · Lv.5
            </button>
            <button
              id="btn-quick-final"
              className="btn-secondary"
              onClick={() => onStartLevel(30)}
              style={{ borderColor: 'rgba(250,204,21,0.55)', color: '#fde047' }}
            >
              <Zap size={15} /> Final Boss · Lv.30
            </button>
          </div>
        </div>

        <div className="world-tabs">
          {WORLDS.map((w) => (
            <button
              key={w.id}
              id={`btn-world-${w.id}`}
              className={`world-tab ${selectedWorld === w.id ? 'active' : ''}`}
              style={{ '--w-accent': w.palette.accent } as React.CSSProperties}
              onClick={() => setSelectedWorld(w.id)}
            >
              <div className="font-display" style={{ fontSize: '0.68rem', color: w.palette.accent, letterSpacing: '0.14em' }}>
                WORLD {w.index} · LV.{w.levels[0]}–{w.levels[1]}
              </div>
              <div className="font-display" style={{ fontSize: '0.84rem', fontWeight: 700, marginTop: '0.2rem' }}>
                {w.name}
              </div>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: '#cbd5e1', fontSize: '1rem' }}>
          <span>{world.description}</span>
          <span className="font-display" style={{ fontSize: '0.72rem', letterSpacing: '0.14em', color: world.palette.accent }}>
            TOTAL SCORE: {saveData.totalScore.toLocaleString()}
          </span>
        </div>

        <div className="levels-grid" style={{ flex: 1, overflowY: 'auto' }}>
          {levels.map((lvl) => {
            const unlocked = lvl.level <= saveData.unlockedLevel || lvl.level === 1;
            const completion = saveData.completedLevels[lvl.level];
            return (
              <div
                key={lvl.level}
                className={`level-card ${lvl.isBossLevel || lvl.isMiniBossLevel ? 'boss' : ''} ${!unlocked ? 'locked' : ''}`}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="font-display" style={{ fontSize: '0.75rem', letterSpacing: '0.16em', color: lvl.isBossLevel ? '#fbbf24' : world.palette.accent }}>
                      LEVEL {lvl.level}
                    </span>
                    <span
                      className="font-display"
                      style={{
                        fontSize: '0.62rem',
                        letterSpacing: '0.12em',
                        color: lvl.isBossLevel ? '#fde047' : lvl.isMiniBossLevel ? '#38bdf8' : '#94a3b8',
                      }}
                    >
                      {lvl.focusTag}
                    </span>
                  </div>

                  <div className="font-display" style={{ fontSize: '1.04rem', fontWeight: 800, marginTop: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span>{lvl.title}</span>
                    {!unlocked && <Lock size={13} color="#94a3b8" />}
                  </div>
                  <p style={{ fontSize: '0.9rem', color: '#cbd5e1', marginTop: '0.35rem', lineHeight: 1.35 }}>
                    {lvl.objective}
                  </p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', gap: '0.2rem' }}>
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          size={14}
                          color={completion && completion.stars >= s ? '#fbbf24' : '#334155'}
                          fill={completion && completion.stars >= s ? '#fbbf24' : 'transparent'}
                        />
                      ))}
                    </div>
                    <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>+{lvl.rewardXp} XP</span>
                  </div>

                  <button
                    id={`btn-start-level-${lvl.level}`}
                    className={lvl.isBossLevel ? 'btn-primary' : 'btn-secondary'}
                    style={{ width: '100%', padding: '0.62rem 0.9rem' }}
                    onClick={() => onStartLevel(lvl.level)}
                  >
                    <Play size={14} fill="currentColor" />
                    {unlocked ? 'Launch' : 'Practice'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
