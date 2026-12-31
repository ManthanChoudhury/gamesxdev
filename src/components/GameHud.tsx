import { Pause, Play, RotateCcw, Star, Volume2, VolumeX, Home, ArrowRight } from 'lucide-react';
import { RED_RANGER } from '../game/data/rangers';
import { ARMOR_TRIMS, TRANSFORMATION_NAMES, type HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onAction: (action: 'attack' | 'heavy' | 'special' | 'ultimate' | 'transform' | 'zord' | 'megazord' | 'dash') => void;
  onSetQuality: (q: 'high' | 'balanced' | 'performance') => void;
  onPause: () => void;
  onResume: () => void;
  onRetry: () => void;
  onNextLevel: (level: number) => void;
  onExitToMenu: () => void;
  onToggleMute: () => void;
}

export function GameHud({
  hud,
  onAction,
  onSetQuality,
  onPause,
  onResume,
  onRetry,
  onNextLevel,
  onExitToMenu,
  onToggleMute,
}: GameHudProps) {
  const trim = ARMOR_TRIMS[hud.armorTrim];
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const enPct = Math.max(0, Math.min(100, (hud.energy / Math.max(1, hud.maxEnergy)) * 100));
  const minutes = Math.floor(hud.elapsed / 60);
  const seconds = Math.floor(hud.elapsed % 60).toString().padStart(2, '0');

  const modeSubtitle = hud.isMegazordActive
    ? 'MEGAZORD OVERDRIVE'
    : hud.isZordActive
      ? 'TYRANNO ZORD PILOT'
      : `${TRANSFORMATION_NAMES[hud.tier]} MODE`;

  const radarSize = 112;
  const radarHalf = radarSize / 2;
  const radarScale = (radarHalf - 10) / Math.max(1, hud.radar.arenaRadius);
  const toRadar = (x: number, z: number) => ({
    left: radarHalf + x * radarScale,
    top: radarHalf - z * radarScale,
  });
  const playerRadar = toRadar(hud.radar.playerX, hud.radar.playerZ);

  return (
    <div className="hud-shell">
      {hud.impactFlash && <div className="anime-impact-flash" />}
      {hud.speedLines && <div className="anime-speed-lines" />}

      {hud.phase === 'playing' && !hud.lockTarget && <div className="reticle" />}

      {hud.phase === 'playing' && hud.lockTarget && (
        <div
          className="lock-reticle"
          style={{ left: `${hud.lockTarget.x}%`, top: `${hud.lockTarget.y}%` }}
        >
          <div className="lock-diamond" />
          <div className="lock-label font-display">{hud.lockTarget.name}</div>
        </div>
      )}

      {/* Projected Overhead Enemy HP & Poise Bars */}
      {hud.phase === 'playing' &&
        hud.enemyBars.map((eb) => (
          <div
            key={eb.id}
            className={`enemy-hp-bar ${eb.isBrute ? 'brute' : ''}`}
            style={{ left: `${eb.x}%`, top: `${eb.y}%` }}
          >
            <div
              className="enemy-hp-fill"
              style={{
                width: `${(eb.hp / Math.max(1, eb.maxHp)) * 100}%`,
                background: eb.staggered
                  ? '#38bdf8'
                  : eb.enraged
                    ? '#fb7185'
                    : eb.hasShield
                      ? '#0ea5e9'
                      : eb.isBrute
                        ? '#f59e0b'
                        : '#ef4444',
              }}
            />
            <div className="enemy-poise-track">
              <div className="enemy-poise-fill" style={{ width: `${eb.staggered ? 0 : eb.poisePct}%` }} />
            </div>
          </div>
        ))}

      {hud.floatingTexts.map((ft) => (
        <div
          key={ft.id}
          className="float-dmg"
          style={{
            left: `${ft.x}%`,
            top: `${ft.y}%`,
            color: ft.color,
            fontSize: ft.crit ? '1.35rem' : '1.05rem',
          }}
        >
          {ft.text}
        </div>
      ))}

      {hud.banner && hud.phase !== 'victory' && hud.phase !== 'defeat' && (
        <div key={hud.banner.id} className="banner-toast">
          <div className="font-display" style={{ fontSize: '1.25rem', fontWeight: 900, letterSpacing: '0.16em', color: hud.banner.accent }}>
            {hud.banner.title}
          </div>
          {hud.banner.subtitle && (
            <div style={{ fontSize: '0.96rem', color: '#e2e8f0', letterSpacing: '0.08em' }}>
              {hud.banner.subtitle}
            </div>
          )}
        </div>
      )}

      {/* Top HUD Row */}
      <div className="hud-top">
        <div className="hud-player">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="font-display" style={{ fontSize: '0.88rem', fontWeight: 800, color: trim.accent }}>
                {hud.isMegazordActive ? 'MEGAZORD' : hud.isZordActive ? RED_RANGER.zord.name.toUpperCase() : RED_RANGER.name.toUpperCase()}
              </div>
              <div style={{ fontSize: '0.76rem', color: '#cbd5e1', letterSpacing: '0.1em' }}>
                {modeSubtitle} · LV.{hud.rangerLevel}
              </div>
            </div>
            <div className="font-display" style={{ fontSize: '0.85rem', fontWeight: 700 }}>
              {hud.hp}/{hud.maxHp}
            </div>
          </div>

          <div className="bar-track" style={{ height: '9px' }}>
            <div
              className="bar-fill"
              style={{
                width: `${hpPct}%`,
                background: hpPct < 30 ? '#ef4444' : trim.accent,
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#94a3b8' }}>
            <span>IGNIS ENERGY</span>
            <span>{Math.floor(hud.energy)}/{hud.maxEnergy}</span>
          </div>
          <div className="bar-track" style={{ height: '6px' }}>
            <div className="bar-fill" style={{ width: `${enPct}%`, background: '#38bdf8' }} />
          </div>

          {(hud.isZordActive || hud.isMegazordActive) && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#fbbf24' }}>
                <span>{hud.isMegazordActive ? 'MEGAZORD POWER' : 'ZORD POWER'}</span>
                <span>{Math.ceil(hud.zordTimeLeft)}s</span>
              </div>
              <div className="bar-track" style={{ height: '6px' }}>
                <div
                  className="bar-fill"
                  style={{ width: `${(hud.zordTimeLeft / hud.zordMaxTime) * 100}%`, background: '#fbbf24' }}
                />
              </div>
            </>
          )}

          {hud.chargePct > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '2px' }}>
              <div style={{ fontSize: '0.68rem', color: hud.chargePct >= 100 ? '#fde047' : '#f97316', letterSpacing: '0.12em' }} className="font-display">
                {hud.chargePct >= 100 ? 'CHARGED SLASH READY!' : 'CHARGING BLADE...'}
              </div>
              <div className="bar-track" style={{ height: '5px' }}>
                <div className="bar-fill" style={{ width: `${hud.chargePct}%`, background: hud.chargePct >= 100 ? '#fde047' : '#f97316' }} />
              </div>
            </div>
          )}
        </div>

        {/* Top-Center: Objective & Boss Bar */}
        <div className="hud-center">
          <div className="hud-obj">
            <div className="font-display" style={{ fontSize: '0.72rem', letterSpacing: '0.16em', color: '#38bdf8' }}>
              LV.{hud.levelNumber} {hud.worldName.toUpperCase()} · WAVE {hud.waveIndex + 1}/{hud.waveCount}
            </div>
            <div style={{ fontSize: '0.9rem', color: '#e2e8f0' }}>
              Enemies: <strong>{hud.enemiesRemaining}</strong>
              {hud.beaconsTotal > 0 && (
                <>
                  {' '}· Beacons: <strong>{hud.beaconsActivated}/{hud.beaconsTotal}</strong>
                </>
              )}
            </div>
          </div>

          {hud.boss && (
            <div className="boss-bar">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                <span className="font-display" style={{ fontSize: '0.82rem', fontWeight: 800, color: hud.boss.vulnerable ? '#38bdf8' : '#fbbf24', letterSpacing: '0.12em' }}>
                  {hud.boss.name} · P{hud.boss.phase}
                  {hud.boss.vulnerable ? ' · VULNERABLE!' : hud.boss.phase >= 2 ? ' · ENRAGED' : ''}
                </span>
                <span className="font-display" style={{ fontSize: '0.75rem', color: '#f8fafc' }}>
                  {hud.boss.hp} / {hud.boss.maxHp}
                </span>
              </div>
              <div className="bar-track" style={{ height: '10px', background: 'rgba(239,68,68,0.18)' }}>
                <div
                  className="bar-fill"
                  style={{
                    width: `${(hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100}%`,
                    background: hud.boss.staggered || hud.boss.vulnerable
                      ? 'linear-gradient(90deg, #0ea5e9, #38bdf8)'
                      : 'linear-gradient(90deg, #dc2626, #f59e0b)',
                  }}
                />
              </div>
              <div className="bar-track" style={{ height: '4px', marginTop: '3px', background: 'rgba(255,255,255,0.12)' }}>
                <div
                  className="bar-fill"
                  style={{
                    width: `${hud.boss.staggered ? 0 : hud.boss.poisePct}%`,
                    background: '#fde047',
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Top-Right: Score, Combo, Timer & Controls */}
        <div className="hud-right">
          <div className="hud-score">
            <div className="font-display" style={{ fontSize: '1.08rem', fontWeight: 800 }}>
              {hud.score.toLocaleString()}
            </div>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
              {minutes}:{seconds}
              {hud.combo > 1 && (
                <span className="font-display" style={{ color: '#fbbf24', marginLeft: '0.5rem', fontWeight: 800 }}>
                  {hud.combo}x
                </span>
              )}
            </div>
          </div>
          <button id="btn-hud-mute" className="btn-icon interactive" onClick={onToggleMute} aria-label="Toggle audio">
            {hud.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <button id="btn-hud-pause" className="btn-icon interactive" onClick={onPause} aria-label="Pause game">
            <Pause size={17} />
          </button>
        </div>
      </div>

      {/* Bottom HUD Row */}
      <div className="hud-bottom">
        {hud.finisherReady && hud.phase === 'playing' && (
          <div className="panel font-display" style={{ padding: '0.38rem 0.95rem', fontSize: '0.76rem', letterSpacing: '0.14em', color: '#fde047', borderColor: 'rgba(253,224,71,0.55)' }}>
            [LMB / RMB] FINISHER READY!
          </div>
        )}
        {hud.nearbyInteract && (
          <div className="panel font-display" style={{ padding: '0.45rem 1rem', fontSize: '0.78rem', letterSpacing: '0.12em', color: '#fbbf24' }}>
            {hud.nearbyInteract}
          </div>
        )}

        <div className="hotbar interactive">
          <button className="ability-btn" onClick={() => onAction('attack')}>
            <span className="keycap" style={{ margin: 0 }}>LMB</span>
            <span className="font-display" style={{ fontSize: '0.68rem' }}>
              {hud.isMegazordActive ? 'SWORD' : hud.isZordActive ? 'CANNON' : 'COMBO'}
            </span>
          </button>

          <button className="ability-btn" onClick={() => onAction('heavy')}>
            <div className="ability-cd" style={{ height: `${(hud.cooldowns.heavy / hud.maxCooldowns.heavy) * 100}%` }} />
            <span className="keycap" style={{ margin: 0 }}>RMB</span>
            <span className="font-display" style={{ fontSize: '0.68rem' }}>HEAVY</span>
          </button>

          <button className="ability-btn" onClick={() => onAction('dash')}>
            <div className="ability-cd" style={{ height: `${(hud.cooldowns.dash / hud.maxCooldowns.dash) * 100}%` }} />
            <span className="keycap" style={{ margin: 0 }}>C</span>
            <span className="font-display" style={{ fontSize: '0.68rem' }}>DASH</span>
          </button>

          <button className="ability-btn" onClick={() => onAction('special')}>
            <div className="ability-cd" style={{ height: `${(hud.cooldowns.special / hud.maxCooldowns.special) * 100}%` }} />
            <span className="keycap" style={{ margin: 0 }}>Q</span>
            <span className="font-display" style={{ fontSize: '0.68rem' }}>INFERNO</span>
          </button>

          <button className="ability-btn" onClick={() => onAction('transform')}>
            <div className="ability-cd" style={{ height: `${(hud.cooldowns.transform / hud.maxCooldowns.transform) * 100}%` }} />
            <span className="keycap" style={{ margin: 0 }}>R</span>
            <span className="font-display" style={{ fontSize: '0.68rem' }}>MORPH</span>
          </button>

          <button
            className={`ability-btn ${hud.zordCharge >= 100 && !hud.isZordActive ? 'ready' : ''}`}
            onClick={() => onAction('zord')}
          >
            <div className="ability-cd" style={{ height: `${hud.zordCharge}%`, background: 'rgba(251, 191, 36, 0.22)' }} />
            <span className="keycap" style={{ margin: 0 }}>Z</span>
            <span className="font-display" style={{ fontSize: '0.68rem' }}>
              {hud.isZordActive ? 'ACTIVE' : `ZORD ${hud.zordCharge}%`}
            </span>
          </button>

          <button
            className={`ability-btn ${hud.megazordCharge >= 100 && !hud.isMegazordActive ? 'ready' : ''}`}
            onClick={() => onAction('megazord')}
          >
            <div className="ability-cd" style={{ height: `${hud.megazordCharge}%`, background: 'rgba(56, 189, 248, 0.26)' }} />
            <span className="keycap" style={{ margin: 0 }}>M</span>
            <span className="font-display" style={{ fontSize: '0.68rem' }}>
              {hud.isMegazordActive ? 'ONLINE' : `MEGA ${hud.megazordCharge}%`}
            </span>
          </button>

          <button className="ability-btn" onClick={() => onAction('ultimate')}>
            <div className="ability-cd" style={{ height: `${(hud.cooldowns.ultimate / hud.maxCooldowns.ultimate) * 100}%` }} />
            <span className="keycap" style={{ margin: 0 }}>X</span>
            <span className="font-display" style={{ fontSize: '0.68rem' }}>SOLARIS</span>
          </button>
        </div>

        {!hud.pointerLocked && hud.phase === 'playing' && (
          <div style={{ fontSize: '0.76rem', color: 'rgba(226,232,240,0.72)', letterSpacing: '0.08em' }}>
            Click arena to lock mouse · Hold [RMB] Charged Slash · [Shift+LMB] Sprint Slash · [F/Tab] Lock-On
          </div>
        )}
      </div>

      {/* Tactical Radar */}
      <div className="tactical-radar" style={{ width: radarSize, height: radarSize }}>
        <div className="radar-ring-inner" />
        <div className="radar-cross-h" />
        <div className="radar-cross-v" />

        {hud.radar.beacons.map((b, i) => {
          const p = toRadar(b.x, b.z);
          return (
            <div
              key={`rb_${i}`}
              className={`radar-beacon ${b.activated ? 'done' : ''}`}
              style={{ left: p.left, top: p.top }}
            />
          );
        })}

        {hud.radar.enemies.map((e, i) => {
          const p = toRadar(e.x, e.z);
          return (
            <div
              key={`re_${i}`}
              className={`radar-enemy ${e.isBoss ? 'boss' : e.isBrute ? 'brute' : ''}`}
              style={{ left: p.left, top: p.top }}
            />
          );
        })}

        <div
          className="radar-player"
          style={{
            left: playerRadar.left,
            top: playerRadar.top,
            transform: `translate(-50%, -50%) rotate(${(hud.radar.playerYaw * 180) / Math.PI}deg)`,
          }}
        />
      </div>

      {hud.phase === 'paused' && (
        <div className="modal-backdrop interactive">
          <div className="panel modal-card">
            <div className="eyebrow">Mission Paused</div>
            <h2 className="font-display" style={{ fontSize: '1.8rem', fontWeight: 900 }}>
              LEVEL {hud.levelNumber} · {hud.levelTitle.toUpperCase()}
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <span className="font-display" style={{ fontSize: '0.68rem', letterSpacing: '0.14em', color: '#94a3b8' }}>
                GRAPHICS QUALITY
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem' }}>
                {(['high', 'balanced', 'performance'] as const).map((q) => (
                  <button
                    key={q}
                    id={`btn-quality-${q}`}
                    className={`tier-btn ${hud.graphicsQuality === q ? 'active' : ''}`}
                    onClick={() => onSetQuality(q)}
                  >
                    {q.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <button id="btn-resume" className="btn-primary" onClick={onResume}>
                <Play size={16} fill="currentColor" /> Resume Mission
              </button>
              <button id="btn-pause-retry" className="btn-secondary" onClick={onRetry}>
                <RotateCcw size={16} /> Restart Level
              </button>
              <button id="btn-pause-menu" className="btn-secondary" onClick={onExitToMenu}>
                <Home size={16} /> Return to Base
              </button>
            </div>
          </div>
        </div>
      )}

      {hud.phase === 'victory' && hud.lastRewards && (
        <div className="modal-backdrop interactive">
          <div className="panel modal-card" style={{ borderColor: 'rgba(34,197,94,0.55)' }}>
            <div className="eyebrow" style={{ color: '#22c55e' }}>Shadow Legion Repelled</div>
            <h2 className="font-display" style={{ fontSize: '2rem', fontWeight: 900 }}>VICTORY</h2>
            {hud.lastRewards.rank && (
              <div className="font-display" style={{ textAlign: 'center', fontSize: '1.15rem', fontWeight: 900, letterSpacing: '0.18em', color: hud.lastRewards.rank === 'S' ? '#fde047' : hud.lastRewards.rank === 'A' ? '#86efac' : '#93c5fd' }}>
                MISSION RANK · {hud.lastRewards.rank}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem' }}>
              {[1, 2, 3].map((s) => (
                <Star
                  key={s}
                  size={34}
                  color={hud.lastRewards!.stars >= s ? '#fbbf24' : '#334155'}
                  fill={hud.lastRewards!.stars >= s ? '#fbbf24' : 'transparent'}
                />
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-around', padding: '0.65rem 0', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>SCORE</div>
                <div className="font-display" style={{ fontSize: '1.25rem', fontWeight: 800 }}>{hud.lastRewards.score.toLocaleString()}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>REWARD XP</div>
                <div className="font-display" style={{ fontSize: '1.25rem', fontWeight: 800, color: '#22c55e' }}>+{hud.lastRewards.xp}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>CORES</div>
                <div className="font-display" style={{ fontSize: '1.25rem', fontWeight: 800, color: '#fbbf24' }}>+{hud.lastRewards.cores}</div>
              </div>
            </div>
            {(hud.lastRewards.bonusCores ?? 0) > 0 && (
              <div style={{ textAlign: 'center', color: '#fbbf24', fontSize: '0.82rem' }}>
                Includes +{hud.lastRewards.bonusCores} bonus cores from challenges, achievements and boss rewards.
              </div>
            )}
            {(hud.lastRewards.unlockedAchievements?.length ?? 0) > 0 && (
              <div className="panel" style={{ padding: '0.65rem 0.8rem', borderColor: 'rgba(250,204,21,0.35)' }}>
                <div className="font-display" style={{ color: '#fde047', fontSize: '0.72rem', letterSpacing: '0.14em', marginBottom: '0.3rem' }}>ACHIEVEMENTS UNLOCKED</div>
                <div style={{ color: '#e2e8f0', fontSize: '0.86rem' }}>{hud.lastRewards.unlockedAchievements?.join(' · ')}</div>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {hud.lastRewards.nextLevel && (
                <button id="btn-next-level" className="btn-primary" onClick={() => onNextLevel(hud.lastRewards!.nextLevel!)}>
                  Next Mission · Level {hud.lastRewards.nextLevel} <ArrowRight size={16} />
                </button>
              )}
              <button className="btn-secondary" onClick={onRetry}>
                <RotateCcw size={16} /> Replay Level
              </button>
              <button className="btn-secondary" onClick={onExitToMenu}>
                <Home size={16} /> Return to Base
              </button>
            </div>
          </div>
        </div>
      )}

      {hud.phase === 'defeat' && (
        <div className="modal-backdrop interactive">
          <div className="panel modal-card" style={{ borderColor: 'rgba(239,68,68,0.55)' }}>
            <div className="eyebrow" style={{ color: '#ef4444' }}>Mission Failed</div>
            <h2 className="font-display" style={{ fontSize: '2rem', fontWeight: 900 }}>DEFEATED</h2>
            <p style={{ color: '#cbd5e1', fontSize: '0.96rem' }}>
              Upgrade Red Ranger&apos;s Ignis Blade, Armor, or Energy Core in the Armory and strike back!
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <button id="btn-retry" className="btn-primary" onClick={onRetry}>
                <RotateCcw size={16} /> Retry Level {hud.levelNumber}
              </button>
              <button id="btn-defeat-menu" className="btn-secondary" onClick={onExitToMenu}>
                <Home size={16} /> Return to Base
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
