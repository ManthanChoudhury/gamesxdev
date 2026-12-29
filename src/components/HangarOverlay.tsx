import { ArrowLeft, Lock, Play, Sparkles, Shield } from 'lucide-react';
import { RANGER_MAP, RANGERS } from '../game/data/rangers';
import { xpToLevel } from '../game/save/SaveManager';
import {
  TRANSFORMATION_NAMES,
  type RangerId,
  type SaveData,
  type TransformationTier,
} from '../game/types';

interface HangarOverlayProps {
  activeRangerId: RangerId;
  activeTier: TransformationTier;
  saveData: SaveData;
  onSelectRanger: (id: RangerId) => void;
  onPreviewTier: (tier: TransformationTier) => void;
  onBack: () => void;
  onDeploy: () => void;
}

const TIERS: TransformationTier[] = [0, 1, 2, 3];

export function HangarOverlay({
  activeRangerId,
  activeTier,
  saveData,
  onSelectRanger,
  onPreviewTier,
  onBack,
  onDeploy,
}: HangarOverlayProps) {
  const ranger = RANGER_MAP[activeRangerId];
  const rangerLevel = xpToLevel(saveData.rangerXp[ranger.id] ?? 0);

  return (
    <div className="overlay-layer">
      <div className="hangar-layout">
        {/* Left Roster Rail */}
        <div className="hangar-col interactive">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.35rem' }}>
            <button id="btn-hangar-back" className="btn-secondary" onClick={onBack} style={{ padding: '0.58rem 0.9rem' }}>
              <ArrowLeft size={16} /> Back
            </button>
            <div>
              <div className="eyebrow">Command Base</div>
              <div className="font-display" style={{ fontSize: '1.05rem', fontWeight: 800 }}>RANGER SQUAD</div>
            </div>
          </div>

          {RANGERS.map((r) => {
            const locked = r.id === 'gold' && !saveData.goldUnlocked;
            const selected = r.id === activeRangerId;
            return (
              <button
                key={r.id}
                id={`btn-select-ranger-${r.id}`}
                className={`ranger-item ${selected ? 'active' : ''}`}
                style={{ '--item-color': r.emissiveColor } as React.CSSProperties}
                disabled={locked}
                onClick={() => onSelectRanger(r.id)}
              >
                <div className="ranger-swatch" />
                <div style={{ flex: 1 }}>
                  <div className="font-display" style={{ fontSize: '0.84rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span>[{r.slot}] {r.name}</span>
                    {locked && <Lock size={13} />}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: '#94a3b8' }}>
                    {locked ? r.unlockRequirement : r.role}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Center Open 3D Stage */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 0' }}>
          <div style={{ textAlign: 'center', textShadow: '0 4px 20px rgba(0,0,0,0.92), 0 0 10px rgba(0,0,0,0.85)' }}>
            <div className="eyebrow">{ranger.codename} · LV.{rangerLevel}</div>
            <div className="font-display" style={{ fontSize: 'clamp(1.6rem, 3vw, 2.5rem)', fontWeight: 900, letterSpacing: '0.08em' }}>
              {ranger.name.toUpperCase()}
            </div>
          </div>

          <div className="panel interactive" style={{ padding: '0.75rem 1rem', width: 'min(420px, 90%)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.45rem', fontSize: '0.78rem', letterSpacing: '0.12em', color: '#cbd5e1' }}>
              <Sparkles size={14} color={ranger.emissiveColor} />
              <span className="font-display">TRANSFORMATION PREVIEW</span>
            </div>
            <div className="tier-strip">
              {TIERS.map((t) => (
                <button
                  key={t}
                  id={`btn-preview-tier-${t}`}
                  className={`tier-btn ${activeTier === t ? 'active' : ''}`}
                  onClick={() => onPreviewTier(t)}
                >
                  {TRANSFORMATION_NAMES[t]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Loadout & Zord Specs */}
        <div className="hangar-col panel interactive" style={{ padding: '1.25rem', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <div className="eyebrow">Element · {ranger.element}</div>
              <div className="font-display" style={{ fontSize: '1.1rem', fontWeight: 800, marginTop: '0.2rem' }}>
                {ranger.weaponName}
              </div>
              <p style={{ fontSize: '0.94rem', color: '#cbd5e1', marginTop: '0.25rem' }}>{ranger.role}</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {([
                ['Power', ranger.stats.power, '#ef4444'],
                ['Speed', ranger.stats.speed, '#eab308'],
                ['Armor', ranger.stats.armor, '#38bdf8'],
                ['Energy', ranger.stats.energy, '#22c55e'],
              ] as const).map(([label, val, color]) => (
                <div key={label} className="stat-row">
                  <div className="stat-label">
                    <span>{label}</span>
                    <span className="font-display" style={{ fontSize: '0.78rem' }}>{val}</span>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${val}%`, background: color }} />
                  </div>
                </div>
              ))}
            </div>

            <div style={{ borderTop: '1px solid var(--line)', paddingTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div>
                <div className="font-display" style={{ fontSize: '0.72rem', letterSpacing: '0.14em', color: ranger.emissiveColor }}>
                  [Q] {ranger.specialName.toUpperCase()}
                </div>
                <div style={{ fontSize: '0.9rem', color: '#cbd5e1' }}>{ranger.specialDesc}</div>
              </div>
              <div>
                <div className="font-display" style={{ fontSize: '0.72rem', letterSpacing: '0.14em', color: '#fbbf24' }}>
                  [X] {ranger.ultimateName.toUpperCase()}
                </div>
                <div style={{ fontSize: '0.9rem', color: '#cbd5e1' }}>{ranger.ultimateDesc}</div>
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--line)', paddingTop: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#38bdf8' }}>
                <Shield size={14} />
                <span className="font-display" style={{ fontSize: '0.74rem', letterSpacing: '0.14em' }}>ASSIGNED ZORD</span>
              </div>
              <div className="font-display" style={{ fontSize: '1rem', fontWeight: 800, marginTop: '0.2rem' }}>
                {ranger.zord.name}
              </div>
              <div style={{ fontSize: '0.9rem', color: '#cbd5e1' }}>
                Weapon: {ranger.zord.weaponName} · Ability: {ranger.zord.abilityName}
              </div>
            </div>
          </div>

          <button id="btn-hangar-deploy" className="btn-primary" style={{ width: '100%' }} onClick={onDeploy}>
            <Play size={16} fill="currentColor" /> Deploy {ranger.name}
          </button>
        </div>
      </div>
    </div>
  );
}
