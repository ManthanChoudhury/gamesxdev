import { ArrowLeft } from 'lucide-react';

interface ControlsOverlayProps {
  onBack: () => void;
}

const CONTROLS: Array<[string, string, string]> = [
  ['W / A / S / D', 'Move Ranger / Zord', 'Relative to camera direction'],
  ['Mouse / MMB', 'Camera Look', 'Click canvas to lock mouse, or hold Middle-Click & drag'],
  ['Left Click', 'Normal Attack', '3-hit weapon combo (or laser/sword in Zord)'],
  ['Right Click', 'Heavy Attack', 'High-damage armor break & shockwave'],
  ['C / Ctrl', 'Dodge Dash', 'Fast evade burst with brief invulnerability frames'],
  ['F / Tab', 'Target Lock-On', 'Auto-frame boss or nearest enemy'],
  ['Space', 'Jump', 'Aerial dodge & leap over ground telegraphs'],
  ['Shift', 'Sprint', 'Boost movement speed'],
  ['E', 'Interact', 'Activate glowing Energy Beacons'],
  ['R', 'Transform', 'Normal → Ranger → Super → Ultimate Mode'],
  ['Q', 'Special Ability', 'Unique signature power per Ranger'],
  ['Z', 'Summon Zord', 'Deploy your Ranger’s giant mech at 100% charge'],
  ['M', 'Combine Megazord', 'Fuse all 5 Zords into the colossal Megazord'],
  ['X', 'Ultimate Attack', 'Massive cinematic AoE finisher'],
  ['1 – 5 / 6', 'Switch Ranger', 'Tag in another squad member (6 = Gold)'],
  ['Esc / P', 'Pause', 'Pause mission or release mouse look'],
];

export function ControlsOverlay({ onBack }: ControlsOverlayProps) {
  return (
    <div className="overlay-layer interactive">
      <div className="modal-backdrop">
        <div className="panel" style={{ width: 'min(760px, 94vw)', padding: '2rem', maxHeight: '88vh', overflowY: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <div>
              <div className="eyebrow">Tactical Manual</div>
              <h2 className="font-display" style={{ fontSize: '1.4rem', fontWeight: 900 }}>CONTROLS</h2>
            </div>
            <button id="btn-controls-back" className="btn-secondary" onClick={onBack}>
              <ArrowLeft size={16} /> Back
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '0.6rem' }}>
            {CONTROLS.map(([key, action, detail]) => (
              <div
                key={key}
                style={{
                  border: '1px solid var(--line)',
                  background: 'rgba(15, 23, 42, 0.7)',
                  padding: '0.65rem 0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.8rem',
                }}
              >
                <span className="keycap" style={{ minWidth: '82px', height: '28px', marginRight: 0 }}>{key}</span>
                <div>
                  <div className="font-display" style={{ fontSize: '0.78rem', fontWeight: 700 }}>{action}</div>
                  <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>{detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
