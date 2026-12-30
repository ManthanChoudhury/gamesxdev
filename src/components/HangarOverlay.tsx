import { ArrowLeft, Play, Sparkles, Shield, ArrowUpCircle, Cpu, Palette } from 'lucide-react';
import { RED_RANGER } from '../game/data/rangers';
import { computeHeroStats } from '../game/combat/combatSystem';
import { xpToLevel } from '../game/save/SaveManager';
import {
  ARMOR_TRIMS,
  getUpgradeCost,
  TRANSFORMATION_NAMES,
  UPGRADE_MAX_LEVEL,
  type ArmorTrimId,
  type SaveData,
  type TransformationTier,
  type UpgradeKey,
} from '../game/types';

interface HangarOverlayProps {
  activeTier: TransformationTier;
  saveData: SaveData;
  onSelectTrim: (trim: ArmorTrimId) => void;
  onPreviewTier: (tier: TransformationTier) => void;
  onPurchaseUpgrade: (key: UpgradeKey) => void;
  onBack: () => void;
  onDeploy: () => void;
}

const TIERS: TransformationTier[] = [0, 1, 2, 3];
const TRIM_KEYS: ArmorTrimId[] = ['crimson', 'solar', 'obsidian', 'prime'];

const UPGRADE_META: Array<{ key: UpgradeKey; label: string; effect: string; accent: string }> = [
  { key: 'weapon', label: 'Ignis Blade', effect: '+10% Attack DMG / lv', accent: '#ef4444' },
  { key: 'armor', label: 'Armor Plating', effect: '+12% Max HP / lv', accent: '#38bdf8' },
  { key: 'speed', label: 'Thruster Boots', effect: '+6% Move Speed / lv', accent: '#eab308' },
  { key: 'energy', label: 'Energy Core', effect: '+15 Max Energy · Regen / lv', accent: '#22c55e' },
  { key: 'special', label: 'Inferno Wave', effect: '+14% Special DMG · -7% CD / lv', accent: '#f97316' },
  { key: 'ultimate', label: 'Solaris Meteor', effect: '+16% Ultimate DMG / lv', accent: '#fde047' },
  { key: 'zord', label: 'Zord Reactor', effect: '+4s Zord · +12% Charge / lv', accent: '#fbbf24' },
];

export function HangarOverlay({
  activeTier,
  saveData,
  onSelectTrim,
  onPreviewTier,
  onPurchaseUpgrade,
  onBack,
  onDeploy,
}: HangarOverlayProps) {
  const rangerLevel = xpToLevel(saveData.rangerXp.red ?? 0);
  const stats = computeHeroStats(RED_RANGER.baseHp, RED_RANGER.baseSpeed, rangerLevel, saveData.upgrades);
  const activeTrim = ARMOR_TRIMS[saveData.armorTrim];

  return (
    <div className="overlay-layer">
      <div className="hangar-layout">
        {/* Left: Red Ranger Upgrades */}
        <div className="hangar-col panel interactive" style={{ padding: '1rem', gap: '0.52rem', overflowY: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
            <button id="btn-hangar-back" className="btn-secondary" onClick={onBack} style={{ padding: '0.5rem 0.8rem' }}>
              <ArrowLeft size={15} /> Back
            </button>
            <div
              id="hangar-morph-cores"
              style={{
                border: '1px solid rgba(251,191,36,0.45)',
                background: 'rgba(251,191,36,0.12)',
                padding: '0.3rem 0.58rem',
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

          <div style={{ marginBottom: '0.2rem' }}>
            <div className="eyebrow">Armory Progression</div>
            <div className="font-display" style={{ fontSize: '0.96rem', fontWeight: 800 }}>RED RANGER UPGRADES</div>
          </div>

          {UPGRADE_META.map((u) => {
            const lvl = saveData.upgrades[u.key] ?? 0;
            const maxed = lvl >= UPGRADE_MAX_LEVEL;
            const cost = getUpgradeCost(lvl);
            const canAfford = !maxed && saveData.morphCores >= cost;
            return (
              <div key={u.key} className="upgrade-row">
                <div style={{ flex: 1 }}>
                  <div className="font-display" style={{ fontSize: '0.72rem', fontWeight: 700, color: u.accent }}>
                    {u.label} <span style={{ color: '#e2e8f0' }}>LV.{lvl}/{UPGRADE_MAX_LEVEL}</span>
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>{u.effect}</div>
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

        {/* Center Open 3D Stage */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 0' }}>
          <div style={{ textAlign: 'center', textShadow: '0 4px 20px rgba(0,0,0,0.92), 0 0 10px rgba(0,0,0,0.85)' }}>
            <div className="eyebrow" style={{ color: activeTrim.accent }}>
              {RED_RANGER.codename} · LV.{rangerLevel} · {activeTrim.label}
            </div>
            <div className="font-display" style={{ fontSize: 'clamp(1.6rem, 3vw, 2.5rem)', fontWeight: 900, letterSpacing: '0.08em' }}>
              {RED_RANGER.name.toUpperCase()}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.45rem', width: 'min(420px, 90%)' }}>
            <div style={{ fontSize: '0.74rem', letterSpacing: '0.14em', color: 'rgba(226,232,240,0.72)', textShadow: '0 2px 8px #000' }}>
              DRAG 3D VIEWPORT TO ROTATE HERO
            </div>
            <div className="panel interactive" style={{ padding: '0.75rem 1rem', width: '100%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.45rem', fontSize: '0.78rem', letterSpacing: '0.12em', color: '#cbd5e1' }}>
                <Sparkles size={14} color={activeTrim.accent} />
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

        {/* Right: Stats, Armor Trim Customization & Red Zord Specs */}
        <div className="hangar-col panel interactive" style={{ padding: '1.1rem', justifyContent: 'space-between', gap: '0.8rem' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.78rem' }}>
            <div>
              <div className="eyebrow">Signature Weapon · {RED_RANGER.element}</div>
              <div className="font-display" style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '0.15rem' }}>
                {RED_RANGER.weaponName}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
              {[
                ['MAX HP', String(stats.maxHp), '#38bdf8'],
                ['ENERGY', String(stats.maxEnergy), '#22c55e'],
                ['DMG MULT', `${Math.round(stats.damageMult * 100)}%`, '#ef4444'],
                ['SPEED', stats.baseSpeed.toFixed(1), '#eab308'],
              ].map(([label, val, color]) => (
                <div key={label} style={{ border: '1px solid var(--line)', padding: '0.45rem 0.6rem', background: 'rgba(15,23,42,0.55)' }}>
                  <div style={{ fontSize: '0.65rem', color: '#94a3b8', letterSpacing: '0.12em' }}>{label}</div>
                  <div className="font-display" style={{ fontSize: '0.96rem', fontWeight: 800, color }}>{val}</div>
                </div>
              ))}
            </div>

            {/* Armor Trim Customization */}
            <div style={{ borderTop: '1px solid var(--line)', paddingTop: '0.68rem', display: 'flex', flexDirection: 'column', gap: '0.42rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Palette size={13} color={activeTrim.accent} />
                <span className="font-display" style={{ fontSize: '0.72rem', letterSpacing: '0.14em', color: '#e2e8f0' }}>
                  ARMOR TRIM
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
                {TRIM_KEYS.map((key) => {
                  const trim = ARMOR_TRIMS[key];
                  const selected = saveData.armorTrim === key;
                  return (
                    <button
                      key={key}
                      id={`btn-trim-${key}`}
                      className={`tier-btn ${selected ? 'active' : ''}`}
                      onClick={() => onSelectTrim(key)}
                      style={{
                        borderColor: selected ? trim.accent : undefined,
                        color: selected ? trim.accent : undefined,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.3rem',
                      }}
                    >
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: trim.accent, display: 'inline-block' }} />
                      {key.toUpperCase()}
                    </button>
                  );
                })}
              </div>
              <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{activeTrim.desc}</div>
            </div>

            <div style={{ borderTop: '1px solid var(--line)', paddingTop: '0.65rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div>
                <div className="font-display" style={{ fontSize: '0.7rem', letterSpacing: '0.14em', color: '#f97316' }}>
                  [Q] {RED_RANGER.specialName.toUpperCase()} · {stats.specialCooldown.toFixed(1)}s CD
                </div>
                <div style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>{RED_RANGER.specialDesc}</div>
              </div>
              <div>
                <div className="font-display" style={{ fontSize: '0.7rem', letterSpacing: '0.14em', color: '#fde047' }}>
                  [X] {RED_RANGER.ultimateName.toUpperCase()}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>{RED_RANGER.ultimateDesc}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#38bdf8', marginTop: '0.15rem' }}>
                <Shield size={13} />
                <span className="font-display" style={{ fontSize: '0.72rem', letterSpacing: '0.12em' }}>
                  ZORD: {RED_RANGER.zord.name.toUpperCase()} ({stats.zordMaxTime}s)
                </span>
              </div>
            </div>
          </div>

          <button id="btn-hangar-deploy" className="btn-primary" style={{ width: '100%', padding: '0.82rem 1.2rem' }} onClick={onDeploy}>
            <Play size={16} fill="currentColor" /> Deploy Red Ranger
          </button>
        </div>
      </div>
    </div>
  );
}
