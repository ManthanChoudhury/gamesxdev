import { ArrowLeft } from 'lucide-react';

interface ControlsOverlayProps {
  onBack: () => void;
}

const CONTROLS: Array<[string, string, string]> = [
  ['W / A / S / D', 'Move Red Ranger', 'Relative to camera direction'],
  ['Mouse / MMB', 'Camera Look', 'Click canvas to lock mouse, or hold Middle-Click & drag'],
  ['Left Click', 'Light Combo / Finisher', '3-hit Ignis Blade combo (executes staggered or low-HP foes)'],
  ['Shift + LMB', 'Sprint Slash', 'Fast guard-breaking lunge cleave while sprinting'],
  ['Jump + LMB', 'Aerial Slam', 'Dive-slam shockwave from mid-air that breaks shields'],
  ['Right Click', 'Heavy Attack', 'Wide armor-breaking strike & poise shatter'],
  ['Hold RMB', 'Charged Flare Slash', 'Hold > 0.45s and release for massive guard-break burst'],
  ['C / Ctrl', 'Dodge Dash', 'Fast evade burst with invulnerability frames (cancels attacks)'],
  ['F / Tab', 'Target Lock-On', 'Auto-frame boss or nearest enemy'],
  ['Space', 'Jump', 'Aerial dodge & leap over ground telegraphs'],
  ['E', 'Interact', 'Activate glowing Energy Beacons'],
  ['R', 'Transform', 'Normal → Ranger → Super → Ultimate Mode'],
  ['Q', 'Inferno Wave', 'Triple blazing shockwave that shatters enemy shields'],
  ['Z', 'Tyranno Rex Zord', 'Summon Red Zord at 100% charge'],
  ['M', 'Megazord Overdrive', 'Boss-scale finisher mode at 100% Megazord charge'],
  ['X', 'Solaris Meteor', 'Ultimate solar pillar & beam finisher'],
  ['Esc / P', 'Pause', 'Pause mission or release mouse look'],
  ['F3', 'Perf Overlay', 'Toggle live FPS, 1% low, draw calls & memory'],
];

export function ControlsOverlay({ onBack }: ControlsOverlayProps) {
  return (
    <div className="overlay-layer interactive">
      <div className="modal-backdrop">
        <div className="panel" style={{ width: 'min(780px, 94vw)', padding: '2rem', maxHeight: '88vh', overflowY: 'auto' }}>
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
                <span className="keycap" style={{ minWidth: '88px', height: '28px', marginRight: 0 }}>{key}</span>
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
