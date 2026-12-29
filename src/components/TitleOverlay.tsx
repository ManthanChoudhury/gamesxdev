import { Play, Shield, Map, Gamepad2, Volume2, VolumeX } from 'lucide-react';
import { RANGER_MAP } from '../game/data/rangers';
import type { RangerId } from '../game/types';

interface TitleOverlayProps {
  activeRangerId: RangerId;
  unlockedLevel: number;
  muted: boolean;
  onPlay: () => void;
  onOpenHangar: () => void;
  onOpenMissions: () => void;
  onOpenControls: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  activeRangerId,
  unlockedLevel,
  muted,
  onPlay,
  onOpenHangar,
  onOpenMissions,
  onOpenControls,
  onToggleMute,
}: TitleOverlayProps) {
  const ranger = RANGER_MAP[activeRangerId];

  return (
    <div className="overlay-layer">
      <div className="title-backdrop">
        <div className="title-top">
          <div className="brand-mark">
            <span className="brand-diamond" />
            <span>GAMESXDEV · 3D ACTION RPG</span>
          </div>
          <button
            id="btn-title-mute"
            className="btn-icon interactive"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>

        <div className="title-hero">
          <div className="eyebrow">Shadow Legion Invasion · World 1–6 Campaign</div>
          <h1 className="title-heading">POWER RANGERS</h1>
          <div className="title-subhead">Rise of the Zords</div>
          <p className="title-desc">
            Command a squad of futuristic Rangers, evolve through 4 transformation tiers, summon towering
            Zords, and combine into the Megazord to defeat colossal alien bosses.
          </p>

          <div className="title-actions interactive">
            <button id="btn-launch-mission" className="btn-primary" onClick={onPlay}>
              <Play size={18} fill="currentColor" />
              {unlockedLevel > 1 ? `Continue · Level ${unlockedLevel}` : 'Launch Mission'}
            </button>
            <button id="btn-open-hangar" className="btn-secondary" onClick={onOpenHangar}>
              <Shield size={16} />
              Rangers &amp; Zords
            </button>
            <button id="btn-open-missions" className="btn-secondary" onClick={onOpenMissions}>
              <Map size={16} />
              Campaign
            </button>
            <button id="btn-open-controls" className="btn-secondary" onClick={onOpenControls}>
              <Gamepad2 size={16} />
              Controls
            </button>
          </div>
        </div>

        <div className="title-footer">
          <div className="quick-keys">
            <span><span className="keycap">WASD</span>Move</span>
            <span><span className="keycap">LMB</span>Attack</span>
            <span><span className="keycap">R</span>Transform</span>
            <span><span className="keycap">Z</span>Zord</span>
            <span><span className="keycap">M</span>Megazord</span>
            <span><span className="keycap">1–5</span>Switch</span>
          </div>
          <div className="font-display" style={{ fontSize: '0.72rem', letterSpacing: '0.16em' }}>
            ACTIVE: <span style={{ color: ranger.emissiveColor }}>{ranger.name.toUpperCase()}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
