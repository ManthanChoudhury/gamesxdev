import { Play, Shield, Map, Gamepad2, Volume2, VolumeX } from 'lucide-react';
import { RED_RANGER } from '../game/data/rangers';
import { ARMOR_TRIMS, type ArmorTrimId } from '../game/types';

interface TitleOverlayProps {
  armorTrim: ArmorTrimId;
  unlockedLevel: number;
  muted: boolean;
  onPlay: () => void;
  onOpenHangar: () => void;
  onOpenMissions: () => void;
  onOpenControls: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  armorTrim,
  unlockedLevel,
  muted,
  onPlay,
  onOpenHangar,
  onOpenMissions,
  onOpenControls,
  onToggleMute,
}: TitleOverlayProps) {
  const trim = ARMOR_TRIMS[armorTrim];

  return (
    <div className="overlay-layer">
      <div className="title-backdrop">
        <div className="title-top">
          <div className="brand-mark">
            <span className="brand-diamond" />
            <span>GAMESXDEV · SOLO 3D ACTION RPG</span>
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
          <div className="eyebrow">Shadow Legion Invasion · 30-Level Campaign</div>
          <h1 className="title-heading">RED RANGER</h1>
          <div className="title-subhead">Rise of the Zords</div>
          <p className="title-desc">
            Master Ignis Blade combos, charged guard-breaks, contextual finishers, 4 transformation
            tiers, and the Tyranno Rex Zord against 12 distinct Shadow Legion enemy archetypes.
          </p>

          <div className="title-actions interactive">
            <button id="btn-launch-mission" className="btn-primary" onClick={onPlay}>
              <Play size={18} fill="currentColor" />
              {unlockedLevel > 1 ? `Continue · Level ${unlockedLevel}` : 'Launch Mission'}
            </button>
            <button id="btn-open-hangar" className="btn-secondary" onClick={onOpenHangar}>
              <Shield size={16} />
              Armory &amp; Zord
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
            <span><span className="keycap">LMB</span>Combo</span>
            <span><span className="keycap">RMB</span>Heavy / Charge</span>
            <span><span className="keycap">C</span>Dash</span>
            <span><span className="keycap">R</span>Transform</span>
            <span><span className="keycap">Z</span>Zord</span>
          </div>
          <div className="font-display" style={{ fontSize: '0.72rem', letterSpacing: '0.16em' }}>
            {RED_RANGER.codename} · <span style={{ color: trim.accent }}>{trim.label}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
