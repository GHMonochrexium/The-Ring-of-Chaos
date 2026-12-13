import { X } from 'lucide-react';

interface HowToPlayModalProps {
  onClose: () => void;
}

const CONTROL_ROWS = [
  { key: 'W / Up Arrow', action: 'Jump' },
  { key: 'A / Left Arrow', action: 'Move Left' },
  { key: 'S', action: 'Crouch' },
  { key: 'D / Right Arrow', action: 'Move Right' },
  { key: 'E / Down Arrow', action: 'Block Incoming Attacks' },
  { key: 'Q / Left Mouse Click', action: 'Normal Attack' },
  { key: '1 / 2 / 3', action: 'Class Abilities 1, 2, 3' },
  { key: '4', action: 'Special Ability' },
  { key: 'Shift / Space', action: 'Quick Dodge Dash' },
];

export function HowToPlayModal({ onClose }: HowToPlayModalProps) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/82 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-lg shadow-2xl p-6 sm:p-8">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h2 className="font-display text-3xl font-bold text-white">
              How To Play
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Controls, blocking, timed counters, and class mechanics
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close How To Play"
            className="p-2 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-5">
          {/* Controls Table */}
          <div>
            <h3 className="text-sm font-semibold text-amber-400 mb-3">
              Keyboard &amp; Mouse Controls
            </h3>
            <div className="divide-y divide-slate-800 border border-slate-800 rounded-md bg-slate-950/60">
              {CONTROL_ROWS.map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between px-3.5 py-2 text-xs"
                >
                  <span className="font-mono-tabular font-semibold text-white">
                    {row.key}
                  </span>
                  <span className="text-slate-300">{row.action}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Combat Mechanics */}
          <div className="flex flex-col gap-4 text-xs text-slate-300 leading-relaxed">
            <div>
              <h3 className="text-sm font-semibold text-white mb-1">
                Health &amp; Victory
              </h3>
              <p>
                Both fighters begin with 250 HP. Reduce your opponent to 0 HP or hold the higher health total when the match timer expires.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-1">
                Blocking &amp; Cooldowns
              </h3>
              <p>
                Hold <strong className="text-white">E</strong> or{' '}
                <strong className="text-white">Down Arrow</strong> to block incoming normal attacks completely. Heavy class abilities chip through guard and timed counters break defenses. Every ability enters its cooldown timer after use.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-1">
                Timed Counterattacks (Key 3)
              </h3>
              <p>
                Activate Ability 3 right as an opponent&apos;s strike is about to connect. Timing it correctly dodges the strike and triggers an automatic counterattack (30 HP for Boxer, 15 HP for Karate). Activating too early or late fails and starts the cooldown.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-1">
                Special Abilities (Key 4)
              </h3>
              <p>
                <strong className="text-red-400">Boxer — Knockout:</strong> 50 HP shockwave hook that launches the rival out of the ring into an uppercut return.{' '}
                <strong className="text-emerald-400">Karate — Enragement:</strong> 10s aura granting 3x damage, 2x movement speed, and faster attacks.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm whitespace-nowrap transition-colors cursor-pointer"
          >
            Back to Menu
          </button>
        </div>
      </div>
    </div>
  );
}
