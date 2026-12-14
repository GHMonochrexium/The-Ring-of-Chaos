import { X } from 'lucide-react';

interface HowToPlayModalProps {
  onClose: () => void;
}

const CONTROL_ROWS = [
  { key: 'W / Up Arrow', action: 'Jump' },
  { key: 'A / Left Arrow', action: 'Move Left' },
  { key: 'S', action: 'Crouch' },
  { key: 'D / Right Arrow', action: 'Move Right' },
  { key: 'F / Down Arrow', action: 'Block Incoming Attacks' },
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
                Fighters begin with 250 HP (1000 HP vs 100 HP if Sky Assassin is in the match). Reduce rivals to 0 HP or hold the higher health total when the timer expires (3:00 in 1v1 &amp; Local 2P, 5:00 in 4-Way FFA). In <strong className="text-emerald-400">Local (2P Live)</strong>, you are matched directly against another player currently searching for a local match. Quick Punch (<strong className="text-white">Q / Click</strong>) applies a 0.5s stun (preserving longer ability stuns), and every 4th quick punch deals +4 extra damage and throws the opponent half the arena away.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-1">
                Blocking &amp; Shield Decay
              </h3>
              <p>
                Hold <strong className="text-white">F</strong> or{' '}
                <strong className="text-white">Down Arrow</strong> to block normal attacks completely (heavy abilities chip through). Holding block drains your shield over 5 seconds until it breaks; releasing block repairs it over 20 seconds total. Punches and standard abilities do not drain your shield, but blocking a Special Ability permanently shatters your block for the rest of the round.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-1">
                Counters, Grapples &amp; Flow (Key 3)
              </h3>
              <p>
                For Boxer and Karate, activate Ability 3 right as an attack lands to dodge and counter (30 HP for Boxer, 15 HP for Karate). For Wrestler, Key 3 triggers <strong className="text-blue-400">Hold Off</strong>. For Bone Breaker, Key 3 triggers <strong className="text-slate-200">Flow</strong> (+30% Flow, faster speed, 2s black aura &amp; i-frames). For Sky Assassin, Key 3 triggers <strong className="text-purple-400">Sky Teleport</strong> high into midair to fuel 10-100 height-scaled Quick Punches. For Momentumist, Key 3 triggers <strong className="text-sky-400">Human Treadmill</strong> (combo into a 3s treadmill rush, throw + 2s stun, and 3x speed boost) while speed scales Quick Punches (4-8 HP) and <strong className="text-sky-400">Momentumal Dash</strong> (10-20 HP + 0.5s reset on hit, up to 3 resets before its 5s cooldown).
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white mb-1">
                Special Abilities (Key 4)
              </h3>
              <p>
                Special abilities begin each match on a 10-second cooldown.{' '}
                <strong className="text-red-400">Boxer — Knockout:</strong> 80 HP shockwave hook launching the rival out of the ring and inflicting Broken Skull.{' '}
                <strong className="text-emerald-400">Karate — Enragement:</strong> 10s aura granting 3x damage and 2x speed.{' '}
                <strong className="text-blue-400">Wrestler — Final Execution:</strong> 100 HP aerial finisher (floored rival only).{' '}
                <strong className="text-slate-200">Bone Breaker — Sinister Judgement:</strong> 115 HP face punch, ricochet &amp; cloud-roof slam (100% Flow only; inflicts Broken Skull + 10s stun).{' '}
                <strong className="text-purple-400">Sky Assassin — Sneakish Dagger:</strong> Instant dagger dealing 5 damage every 1 second, capped at 100 total damage.{' '}
                <strong className="text-sky-400">Momentumist — Obliteration Ram:</strong> 130 HP rewind zoom-in into a 6x speed ram that sends the first rival across the arena, launches them into the moon, and axe-kicks them back down into the ring.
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
