import { ArrowLeft, Lock, Play, Sparkles, Shield, ArrowUpCircle, Cpu } from 'lucide-react';
import { RANGER_MAP, RANGERS } from '../game/data/rangers';
import { xpToLevel } from '../game/save/SaveManager';
import {
  getUpgradeCost,
  TRANSFORMATION_NAMES,
  UPGRADE_MAX_LEVEL,
  type RangerId,
  type SaveData,
  type TransformationTier,
  type UpgradeKey,
} from '../game/types';

interface HangarOverlayProps {
  activeRangerId: RangerId;
  activeTier: TransformationTier;
  saveData: SaveData;
  onSelectRanger: (id: RangerId) => void;
  onPreviewTier: (tier: TransformationTier) => void;
  onPurchaseUpgrade: (key: UpgradeKey) => void;
  onBack: () => void;
  onDeploy: () => void;
}

const TIERS: TransformationTier[] = [0, 1, 2, 3];

const UPGRADE_META: Array<{ key: UpgradeKey; label: string; effect: string; accent: string }> = [
  { key: 'weapon', label: 'Weapon Tier', effect: '+10% DMG / lv', accent: '#ef4444' },
  { key: 'armor', label: 'Armor Plating', effect: '+12% Max HP / lv', accent: '#38bdf8' },
  { key: 'zord', label: 'Zord Reactor', effect: '+4s Zord · +12% Charge / lv', accent: '#fbbf24' },
];

export function HangarOverlay({
  activeRangerId,
  activeTier,
  saveData,
  onSelectRanger,
  onPreviewTier,
  onPurchaseUpgrade,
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

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem', width: 'min(420px, 90%)' }}>
            <div style={{ fontSize: '0.74rem', letterSpacing: '0.14em', color: 'rgba(226,232,240,0.72)', textShadow: '0 2px 8px #000' }}>
              DRAG 3D VIEWPORT TO ROTATE HERO
            </div>
            <div className="panel interactive" style={{ padding: '0.75rem 1rem', width: '100%' }}>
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
        </div>

        {/* Right Loadout, Zord Specs & Squad Upgrades */}
        <div className="hangar-col panel interactive" style={{ padding: '1.15rem', justifyContent: 'space-between', gap: '0.85rem' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.82rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div className="eyebrow">Element · {ranger.element}</div>
                <div className="font-display" style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '0.15rem' }}>
                  {ranger.weaponName}
                </div>
              </div>
              <div
                id="hangar-morph-cores"
                style={{
                  border: '1px solid rgba(251,191,36,0.45)',
                  background: 'rgba(251,191,36,0.12)',
                  padding: '0.32rem 0.6rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <Cpu size={14} color="#fbbf24" />
                <span className="font-display" style={{ fontSize: '0.8rem', fontWeight: 800, color: '#fbbf24' }}>
                  {saveData.morphCores}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {([
                ['Power', ranger.stats.power, '#ef4444'],
                ['Speed', ranger.stats.speed, '#eab308'],
                ['Armor', ranger.stats.armor, '#38bdf8'],
                ['Energy', ranger.stats.energy, '#22c55e'],
              ] as const).map(([label, val, color]) => (
                <div key={label} className="stat-row">
                  <div className="stat-label" style={{ fontSize: '0.78rem' }}>
                    <span>{label}</span>
                    <span className="font-display" style={{ fontSize: '0.72rem' }}>{val}</span>
                  </div>
                  <div className="bar-track" style={{ height: '6px' }}>
                    <div className="bar-fill" style={{ width: `${val}%`, background: color }} />
                  </div>
                </div>
              ))}
            </div>

            {/* Squad Tech Upgrades */}
            <div style={{ borderTop: '1px solid var(--line)', paddingTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.48rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="font-display" style={{ fontSize: '0.72rem', letterSpacing: '0.14em', color: '#fbbf24' }}>
                  SQUAD TECH UPGRADES
                </span>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Morph Cores</span>
              </div>
              {UPGRADE_META.map((u) => {
                const lvl = saveData.upgrades[u.key] ?? 0;
                const maxed = lvl >= UPGRADE_MAX_LEVEL;
                const cost = getUpgradeCost(lvl);
                const canAfford = !maxed && saveData.morphCores >= cost;
                return (
                  <div key={u.key} className="upgrade-row">
                    <div style={{ flex: 1 }}>
                      <div className="font-display" style={{ fontSize: '0.74rem', fontWeight: 700, color: u.accent }}>
                        {u.label} <span style={{ color: '#e2e8f0' }}>LV.{lvl}/{UPGRADE_MAX_LEVEL}</span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>{u.effect}</div>
                    </div>
                    <button
                      id={`btn-upgrade-${u.key}`}
                      className="upgrade-btn"
                      disabled={!canAfford}
                      onClick={() => onPurchaseUpgrade(u.key)}
                    >
                      {maxed ? (
                        'MAX'
                      ) : (
                        <>
                          <ArrowUpCircle size={13} /> {cost}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            <div style={{ borderTop: '1px solid var(--line)', paddingTop: '0.7rem', display: 'flex', flexDirection: 'column', gap: '0.48rem' }}>
              <div>
                <div className="font-display" style={{ fontSize: '0.7rem', letterSpacing: '0.14em', color: ranger.emissiveColor }}>
                  [Q] {ranger.specialName.toUpperCase()}
                </div>
                <div style={{ fontSize: '0.84rem', color: '#cbd5e1' }}>{ranger.specialDesc}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#38bdf8', marginTop: '0.2rem' }}>
                <Shield size={13} />
                <span className="font-display" style={{ fontSize: '0.72rem', letterSpacing: '0.12em' }}>
                  ZORD: {ranger.zord.name.toUpperCase()}
                </span>
              </div>
            </div>
          </div>

          <button id="btn-hangar-deploy" className="btn-primary" style={{ width: '100%', padding: '0.82rem 1.2rem' }} onClick={onDeploy}>
            <Play size={16} fill="currentColor" /> Deploy {ranger.name}
          </button>
        </div>
      </div>
    </div>
  );
}
