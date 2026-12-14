import { ArrowLeft, Swords, Target, Users } from 'lucide-react';
import {
  CLASS_DEFINITIONS,
  DIFFICULTY_CONFIGS,
  Difficulty,
  DummyBehavior,
  FighterClass,
  GameMode,
} from '../game/types';
import { ClassPortrait } from './ClassPortrait';
import { ClassPreviewCanvas } from './ClassPreviewCanvas';

interface SetupScreenProps {
  mode: GameMode;
  p1Class: FighterClass;
  p2Class: FighterClass;
  difficulty: Difficulty;
  dummyBehavior: DummyBehavior;
  localPlayerName: string;
  localSearchingCount: number;
  localOnlineCount: number;
  onSelectMode: (m: GameMode) => void;
  onSelectP1: (c: FighterClass) => void;
  onSelectP2: (c: FighterClass) => void;
  onSelectDifficulty: (d: Difficulty) => void;
  onSelectDummyBehavior: (b: DummyBehavior) => void;
  onChangeLocalPlayerName: (name: string) => void;
  onBack: () => void;
  onStartFight: () => void;
}

const CLASSES: FighterClass[] = [
  'boxer',
  'karate',
  'wrestler',
  'bone_breaker',
  'sky_assassin',
  'momentumist',
];

const DUMMY_CONFIGS: {
  id: DummyBehavior;
  label: string;
  subtitle: string;
  bullets: string[];
}[] = [
  {
    id: 'idle',
    label: 'Idle Dummy',
    subtitle: 'Pure Combo Lab',
    bullets: [
      'Stands still without attacking or blocking',
      'Auto-heals after combos finish',
      'Ideal for testing combo damage & cooldowns',
    ],
  },
  {
    id: 'blocking',
    label: 'Blocking Dummy',
    subtitle: 'Guard & Shield Test',
    bullets: [
      'Continuously holds block (F) when able',
      'Test chip damage, 5s shield decay & breaks',
      'Auto-restores shield shortly after breaking',
    ],
  },
  {
    id: 'attacking',
    label: 'Attacking Dummy',
    subtitle: 'Defense & Counter Drill',
    bullets: [
      'Approaches and swings on a steady cadence',
      'Does not block or dodge your strikes',
      'Great for practicing blocks, dodges & counters',
    ],
  },
];

export function SetupScreen({
  mode,
  p1Class,
  p2Class,
  difficulty,
  dummyBehavior,
  localPlayerName,
  localSearchingCount,
  localOnlineCount,
  onSelectMode,
  onSelectP1,
  onSelectP2,
  onSelectDifficulty,
  onSelectDummyBehavior,
  onChangeLocalPlayerName,
  onBack,
  onStartFight,
}: SetupScreenProps) {
  const isPractice = mode === 'practice';
  const isLocal = mode === 'local';

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/86 backdrop-blur-xs p-4 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-7xl bg-slate-900/95 border border-slate-800 rounded-lg shadow-2xl p-5 sm:p-7 my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Main Menu</span>
            </button>
            <div>
              <h2 className="font-display text-3xl font-extrabold text-white leading-none">
                {isPractice
                  ? 'Training Setup'
                  : isLocal
                  ? 'Local Multiplayer Setup'
                  : mode === 'ffa'
                  ? 'Free-For-All Setup'
                  : 'Match Setup'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {isPractice
                  ? 'Test combos, damage totals, and cooldowns with custom dummy behavior'
                  : isLocal
                  ? 'Search for another live player currently playing and searching for a local match'
                  : mode === 'ffa'
                  ? 'Battle 3 random class bots in a 4-way FFA. Choose bot difficulty and pick your fighter.'
                  : 'Choose AI difficulty and select your fighting class'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {/* Mode Switch */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => onSelectMode('versus')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                  mode === 'versus'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                VS AI (1v1)
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('local')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                  mode === 'local'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Local (2P Live)
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('ffa')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                  mode === 'ffa'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                FFA (4-Way Free-For-All)
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('practice')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                  mode === 'practice'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Practice Dummy
              </button>
            </div>

            {/* Opponent / Dummy Class Selector */}
            <div className="flex items-center gap-2.5">
              <span className="text-xs text-slate-400 whitespace-nowrap">
                {isPractice
                  ? 'Dummy Class:'
                  : isLocal
                  ? 'Opponent:'
                  : mode === 'ffa'
                  ? 'Opponents:'
                  : 'AI Opponent:'}
              </span>
              {isLocal ? (
                <div className="px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-950/70 border border-emerald-500/60 text-emerald-300">
                  Live Player ({localSearchingCount} Searching)
                </div>
              ) : mode === 'ffa' ? (
                <div className="px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-950/70 border border-emerald-600/60 text-emerald-300">
                  3 Random Bots ({difficulty.toUpperCase()}) · 5:00 Clock
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-md">
                  {CLASSES.map((cid) => (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => onSelectP2(cid)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                        p2Class === cid
                          ? cid === 'boxer'
                            ? 'bg-red-600 text-white'
                            : cid === 'wrestler'
                            ? 'bg-blue-600 text-white'
                            : cid === 'bone_breaker'
                            ? 'bg-slate-700 text-white'
                            : cid === 'sky_assassin'
                            ? 'bg-purple-600 text-white'
                            : cid === 'momentumist'
                            ? 'bg-gradient-to-r from-blue-600 to-slate-900 text-white border border-sky-400/60'
                            : 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {CLASS_DEFINITIONS[cid].name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Difficulty OR Dummy Behavior OR Local Matchmaking */}
        <div className="py-5 border-b border-slate-800">
          {isLocal ? (
            <>
              <div className="text-xs font-semibold text-emerald-400 mb-3">
                1. Local Matchmaking (Real Opponent)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-md border border-emerald-500/40 bg-slate-950/70 flex flex-col justify-between gap-2">
                  <div>
                    <div className="font-display text-xl font-bold text-white">
                      Search for Live Opponent
                    </div>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Pairs you with another person currently playing Iron Ring Championship and searching for a Local Match. Both players fight in real time using their chosen class.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono-tabular pt-1">
                    <span className="text-emerald-400 font-bold">
                      {localSearchingCount} searching right now
                    </span>
                    <span aria-hidden="true" className="text-slate-700">·</span>
                    <span className="text-slate-400">{localOnlineCount} players online</span>
                  </div>
                </div>

                <div className="p-4 rounded-md border border-slate-800 bg-slate-950/70 flex flex-col justify-center gap-2">
                  <label
                    htmlFor="local-fighter-name"
                    className="text-xs font-semibold text-slate-300"
                  >
                    Your Fighter Name (Shown to Opponent)
                  </label>
                  <input
                    id="local-fighter-name"
                    type="text"
                    maxLength={16}
                    value={localPlayerName}
                    onChange={(e) => onChangeLocalPlayerName(e.target.value)}
                    placeholder="Fighter"
                    className="w-full px-3 py-2 rounded-md bg-slate-900 border border-slate-700 focus:border-emerald-400 focus:outline-none text-sm text-white font-medium"
                  />
                </div>
              </div>
            </>
          ) : isPractice ? (
            <>
              <div className="text-xs font-semibold text-sky-400 mb-3">
                1. Select Training Dummy Behavior
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {DUMMY_CONFIGS.map((cfg) => {
                  const active = dummyBehavior === cfg.id;
                  return (
                    <button
                      key={cfg.id}
                      type="button"
                      onClick={() => onSelectDummyBehavior(cfg.id)}
                      className={`text-left p-4 rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'border-sky-400 bg-slate-800/85'
                          : 'border-slate-800 bg-slate-950/65 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-xl font-bold text-white">
                          {cfg.label}
                        </span>
                        <span className="text-xs text-slate-400">{cfg.subtitle}</span>
                      </div>
                      <ul className="mt-2.5 flex flex-col gap-1 text-xs text-slate-300">
                        {cfg.bullets.map((b) => (
                          <li key={b} className="truncate">
                            · {b}
                          </li>
                        ))}
                      </ul>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="text-xs font-semibold text-amber-400 mb-3">
                {mode === 'ffa' ? '1. Select FFA Bot Difficulty (All 3 Bots)' : '1. Select AI Opponent Difficulty'}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {DIFFICULTY_CONFIGS.map((cfg) => {
                  const active = difficulty === cfg.id;
                  return (
                    <button
                      key={cfg.id}
                      type="button"
                      onClick={() => onSelectDifficulty(cfg.id)}
                      className={`text-left p-4 rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-slate-800/85'
                          : 'border-slate-800 bg-slate-950/65 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-xl font-bold text-white">
                          {cfg.label}
                        </span>
                        <span className="text-xs text-slate-400">{cfg.subtitle}</span>
                      </div>
                      <ul className="mt-2.5 flex flex-col gap-1 text-xs text-slate-300">
                        {cfg.bullets.map((b) => (
                          <li key={b} className="truncate">
                            · {b}
                          </li>
                        ))}
                      </ul>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Class Selection with Separate 2D Character Previews */}
        <div className="py-5">
          <div className="text-xs font-semibold text-amber-400 mb-3">
            2. Select Your Class
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {CLASSES.map((cid) => {
              const def = CLASS_DEFINITIONS[cid];
              const selected = p1Class === cid;
              const isBoxer = cid === 'boxer';
              const isWrestler = cid === 'wrestler';
              const isBoneBreaker = cid === 'bone_breaker';
              const isSkyAssassin = cid === 'sky_assassin';
              const isMomentumist = cid === 'momentumist';

              return (
                <div
                  key={cid}
                  onClick={() => onSelectP1(cid)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectP1(cid);
                    }
                  }}
                  className={`rounded-md border p-3.5 transition-colors cursor-pointer flex flex-col gap-3 ${
                    selected
                      ? isBoxer
                        ? 'border-red-500 bg-slate-800/80'
                        : isWrestler
                        ? 'border-blue-500 bg-slate-800/80'
                        : isBoneBreaker
                        ? 'border-slate-300 bg-slate-800/85'
                        : isSkyAssassin
                        ? 'border-purple-500 bg-slate-800/80'
                        : isMomentumist
                        ? 'border-sky-400 bg-slate-800/85'
                        : 'border-emerald-500 bg-slate-800/80'
                      : 'border-slate-800 bg-slate-950/65 hover:border-slate-700'
                  }`}
                >
                  {/* Live 2D Animated Preview Canvas + Portrait Header */}
                  <div className="flex flex-col gap-2.5">
                    <div className="h-36 rounded-md overflow-hidden border border-slate-700/80 bg-slate-950">
                      <ClassPreviewCanvas fighterClass={cid} />
                    </div>
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-sm overflow-hidden border border-slate-700 shrink-0">
                        <ClassPortrait fighterClass={cid} className="w-full h-full" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-xl font-extrabold text-white leading-none">
                          {def.name}
                        </div>
                        <div className="text-xs text-slate-400 truncate mt-0.5">
                          {def.title}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Fighting Style & Full Abilities Breakdown */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {def.styleSummary}
                    </p>

                    <div className="flex flex-col gap-1.5">
                      {def.abilities.map((ab) => (
                        <div
                          key={ab.slot}
                          className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-sm bg-slate-900/90 border border-slate-800/90 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-white">
                              [{ab.keyLabel}] {ab.name}
                            </div>
                            <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                              {ab.description}
                            </div>
                          </div>
                          <div className="text-right font-mono-tabular shrink-0">
                            <div
                              className={
                                ab.slot === 'special'
                                  ? 'text-amber-400 font-bold'
                                  : isBoxer
                                  ? 'text-red-400 font-semibold'
                                  : isWrestler
                                  ? 'text-blue-400 font-semibold'
                                  : isBoneBreaker
                                  ? 'text-slate-200 font-semibold'
                                  : isSkyAssassin
                                  ? 'text-purple-400 font-semibold'
                                  : isMomentumist
                                  ? 'text-sky-400 font-semibold'
                                  : 'text-emerald-400 font-semibold'
                              }
                            >
                              {ab.damageText}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {ab.cooldown > 0 ? `${ab.cooldown}s CD` : 'Quick'}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-slate-300">
            {isLocal ? (
              <>
                Local Matchmaking:{' '}
                <strong className="text-emerald-300">{localPlayerName || 'Fighter'}</strong>{' '}
                ({CLASS_DEFINITIONS[p1Class].name}) vs{' '}
                <strong className="text-white">Live Opponent</strong>{' '}
                · {localSearchingCount} searching · {localOnlineCount} online
              </>
            ) : isPractice ? (
              <>
                Training:{' '}
                <strong className="text-white">{CLASS_DEFINITIONS[p1Class].name}</strong>{' '}
                vs{' '}
                <strong className="text-sky-300">
                  {CLASS_DEFINITIONS[p2Class].name} ({dummyBehavior.toUpperCase()} DUMMY)
                </strong>{' '}
                · Auto-Heal &amp; Combo Tracker
              </>
            ) : mode === 'ffa' ? (
              <>
                FFA Match:{' '}
                <strong className="text-white">{CLASS_DEFINITIONS[p1Class].name}</strong>{' '}
                vs{' '}
                <strong className="text-emerald-300">3 Random Bots ({difficulty.toUpperCase()} AI)</strong>{' '}
                · 5-Minute Clock · 4-Way Free-For-All · Last Standing Wins!
              </>
            ) : (
              <>
                Matchup:{' '}
                <strong className="text-white">{CLASS_DEFINITIONS[p1Class].name}</strong>{' '}
                vs{' '}
                <strong className="text-white">
                  {CLASS_DEFINITIONS[p2Class].name} ({difficulty.toUpperCase()} BOT)
                </strong>{' '}
                · 250 HP Each (1000 HP vs 100 HP if Sky Assassin)
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onStartFight}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-md font-bold text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isLocal
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                : isPractice
                ? 'bg-sky-600 hover:bg-sky-500 text-white'
                : mode === 'ffa'
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
            }`}
          >
            {isLocal ? (
              <Users className="w-4 h-4" />
            ) : isPractice ? (
              <Target className="w-4 h-4" />
            ) : (
              <Swords className="w-4 h-4" />
            )}
            <span>
              {isLocal
                ? 'SEARCH FOR LOCAL MATCH'
                : isPractice
                ? 'ENTER PRACTICE'
                : mode === 'ffa'
                ? 'ENTER FFA BRAWL'
                : 'ENTER ARENA'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
