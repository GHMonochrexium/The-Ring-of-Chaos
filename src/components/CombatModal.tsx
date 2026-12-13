import { CLASS_DEFINITIONS, Difficulty, HudSnapshot } from '../game/types';
import { ClassPortrait } from './ClassPortrait';

interface CombatModalProps {
  hud: HudSnapshot;
  difficulty: Difficulty;
  onResume: () => void;
  onRematch: () => void;
  onChangeSetup: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}

export function CombatModal({
  hud,
  difficulty,
  onResume,
  onRematch,
  onChangeSetup,
  onOpenSettings,
  onMainMenu,
}: CombatModalProps) {
  if (hud.phase === 'PAUSED') {
    const isPractice = hud.mode === 'practice';
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/78 backdrop-blur-xs p-4">
        <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-lg p-6 shadow-2xl">
          <h2 className="font-display text-3xl font-bold text-white">
            {isPractice ? 'Practice Paused' : 'Match Paused'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {isPractice
              ? `${hud.p1.name} vs ${hud.p2.name} (${hud.practice.dummyBehavior.toUpperCase()} DUMMY)`
              : `${hud.p1.name} vs ${hud.p2.name} (${difficulty.toUpperCase()} BOT)`}
          </p>

          <div className="flex flex-col gap-2.5 mt-6">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-2.5 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              {isPractice ? 'Resume Training' : 'Resume Fight'}
            </button>
            <button
              type="button"
              onClick={onRematch}
              className="w-full py-2.5 px-4 rounded-md bg-slate-800 hover:bg-slate-700 text-white font-medium text-sm transition-colors cursor-pointer"
            >
              {isPractice ? 'Reset Training Area' : 'Restart Match'}
            </button>
            <button
              type="button"
              onClick={onChangeSetup}
              className="w-full py-2.5 px-4 rounded-md bg-slate-800 hover:bg-slate-700 text-white font-medium text-sm transition-colors cursor-pointer"
            >
              {isPractice ? 'Change Class / Dummy' : 'Change Setup'}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full py-2.5 px-4 rounded-md bg-slate-800 hover:bg-slate-700 text-white font-medium text-sm transition-colors cursor-pointer"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="w-full py-2.5 px-4 rounded-md bg-red-950/70 hover:bg-red-900/80 border border-red-800/70 text-red-100 font-semibold text-sm transition-colors cursor-pointer"
            >
              {isPractice ? 'Leave Training Area' : 'Leave Fight'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'FINISHED') {
    const isDraw = hud.winner === 'draw';
    const playerWon = hud.winner === 'p1';
    const showcase = playerWon ? hud.p1 : hud.p2;
    const def = CLASS_DEFINITIONS[showcase.fighterClass];

    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/82 backdrop-blur-xs p-4">
        <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-lg p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center gap-4 pb-5 border-b border-slate-800">
            <div className="w-20 h-20 rounded-md overflow-hidden border border-slate-700 bg-slate-950 shrink-0">
              <ClassPortrait
                fighterClass={showcase.fighterClass}
                className="w-full h-full"
              />
            </div>
            <div>
              <div
                className={`text-xs font-bold tracking-wide ${
                  isDraw
                    ? 'text-amber-400'
                    : playerWon
                    ? 'text-emerald-400'
                    : 'text-red-400'
                }`}
              >
                {isDraw ? 'DRAW MATCH' : playerWon ? 'VICTORY' : 'DEFEAT'}
              </div>
              <h2 className="font-display text-4xl font-extrabold text-white mt-0.5">
                {isDraw
                  ? 'Double Knockout'
                  : playerWon
                  ? `${def.name} Wins!`
                  : `${def.name} Bot Wins`}
              </h2>
              <div className="text-xs text-slate-400 mt-1">
                Remaining HP: {hud.p1.hp} HP vs {hud.p2.hp} HP
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-slate-800">
            <div>
              <div className="text-xs text-slate-400">Damage Dealt</div>
              <div className="font-mono-tabular text-xl font-bold text-white mt-1">
                {hud.p1.stats.damageDealt} HP
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Abilities Hit</div>
              <div className="font-mono-tabular text-xl font-bold text-white mt-1">
                {hud.p1.stats.abilitiesLanded}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Counters</div>
              <div className="font-mono-tabular text-xl font-bold text-white mt-1">
                {hud.p1.stats.countersSucceeded}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Blocked</div>
              <div className="font-mono-tabular text-xl font-bold text-white mt-1">
                {hud.p1.stats.attacksBlocked}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 mt-6">
            <button
              type="button"
              onClick={onRematch}
              className="w-full sm:flex-1 py-3 px-4 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm whitespace-nowrap transition-colors cursor-pointer"
            >
              REMATCH
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="w-full sm:flex-1 py-3 px-4 rounded-md bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm whitespace-nowrap transition-colors cursor-pointer"
            >
              MAIN MENU
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
