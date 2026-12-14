import {
  Flame,
  LogOut,
  Pause,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  AbilityMetadata,
  AbilitySlot,
  CLASS_DEFINITIONS,
  Difficulty,
  DummyBehavior,
  FighterClass,
  FighterHudData,
  HudSnapshot,
} from '../game/types';
import { ClassPortrait } from './ClassPortrait';

interface CombatHudProps {
  hud: HudSnapshot;
  difficulty: Difficulty;
  localSlot?: 'p1' | 'p2';
  localNames?: { p1: string; p2: string };
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onLeave: () => void;
  onTriggerAbility: (slot: AbilitySlot) => void;
  onSkipReplay: () => void;
  onSetDummyBehavior: (b: DummyBehavior) => void;
  onToggleInstantCooldowns: () => void;
  onResetCooldowns: () => void;
  onResetDummy: () => void;
}

function HealthHeaderBar({
  fighter,
  sublabel,
  alignRight,
}: {
  fighter: FighterHudData;
  sublabel: string;
  alignRight: boolean;
}) {
  const hpPct = Math.max(0, Math.min(100, (fighter.hp / fighter.maxHp) * 100));
  const trailPct = Math.max(0, Math.min(100, (fighter.trailHp / fighter.maxHp) * 100));
  const isBoxer = fighter.fighterClass === 'boxer';
  const isWrestler = fighter.fighterClass === 'wrestler';
  const isBoneBreaker = fighter.fighterClass === 'bone_breaker';
  const isSkyAssassin = fighter.fighterClass === 'sky_assassin';
  const isMomentumist = fighter.fighterClass === 'momentumist';

  const shieldPct = Math.max(
    0,
    Math.min(100, Math.round((fighter.shieldHp / Math.max(1, fighter.maxShield)) * 100))
  );
  const repairRemaining = Math.max(0, (fighter.maxShield - fighter.shieldHp) / 5);

  const debuffs: string[] = [];
  if (fighter.daggerBleedRemaining > 0) {
    debuffs.push(`DAGGER ${fighter.daggerBleedRemaining} LEFT`);
  }
  if (fighter.brokenSkull) debuffs.push('SKULL BROKEN');
  if (fighter.brokenHandAbilities.length > 0) {
    debuffs.push(
      fighter.brokenHandAbilities.length > 1
        ? `HAND BROKEN (${fighter.brokenHandAbilities.length})`
        : 'HAND BROKEN'
    );
  }

  const statusText =
    fighter.enragedRemaining > 0
      ? `ENRAGED ${fighter.enragedRemaining.toFixed(1)}s`
      : fighter.treadmillSpeedRemaining > 0
      ? `3x SPEED ${fighter.treadmillSpeedRemaining.toFixed(1)}s`
      : fighter.chargeRemaining > 0
      ? `CHARGE 2x ${fighter.chargeRemaining.toFixed(1)}s`
      : fighter.blackAuraRemaining > 0
      ? `SHADOW AURA ${fighter.blackAuraRemaining.toFixed(1)}s`
      : fighter.flooredRemaining > 0
      ? `FLOORED ${fighter.flooredRemaining.toFixed(1)}s`
      : fighter.stunRemaining > 0
      ? `STUNNED ${fighter.stunRemaining.toFixed(1)}s`
      : fighter.animState === 'ABILITY_3_STANCE'
      ? 'COUNTER TIMING'
      : fighter.animState === 'BLOCK'
      ? 'BLOCKING'
      : debuffs.length > 0
      ? debuffs.join(' · ')
      : fighter.shieldPermanentlyBroken
      ? 'NO BLOCK'
      : fighter.shieldBroken
      ? 'SHIELD BROKEN'
      : 'READY';

  const shieldLabel = fighter.shieldPermanentlyBroken
    ? 'BLOCK SHATTERED'
    : fighter.shieldBroken
    ? `REPAIRING ${repairRemaining.toFixed(1)}s`
    : fighter.animState === 'BLOCK'
    ? `SHIELD ${shieldPct}% · ${(fighter.shieldHp / 20).toFixed(1)}s`
    : `SHIELD ${shieldPct}%`;

  return (
    <div
      className={`flex items-start gap-3 flex-1 min-w-0 ${
        alignRight ? 'flex-row-reverse text-right' : 'flex-row text-left'
      }`}
    >
      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-md overflow-hidden border border-slate-700 bg-slate-900 shrink-0 shadow-lg">
        <ClassPortrait
          fighterClass={fighter.fighterClass}
          mirrored={alignRight}
          className="w-full h-full"
        />
      </div>

      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <div
          className={`flex items-baseline justify-between gap-2 ${
            alignRight ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          <div className="flex items-baseline gap-2 min-w-0">
            <span
              className={`font-display text-lg sm:text-xl font-extrabold tracking-wide truncate ${
                isBoxer
                  ? 'text-red-400'
                  : isWrestler
                  ? 'text-blue-400'
                  : isBoneBreaker
                  ? 'text-slate-200'
                  : isSkyAssassin
                  ? 'text-purple-400'
                  : isMomentumist
                  ? 'text-sky-400'
                  : 'text-slate-100'
              }`}
            >
              {fighter.name}
            </span>
            <span className="hidden md:inline text-xs text-slate-400 whitespace-nowrap">
              {sublabel}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono-tabular shrink-0">
            <span
              className={
                fighter.enragedRemaining > 0
                  ? 'text-red-400 font-bold'
                  : fighter.treadmillSpeedRemaining > 0 || fighter.chargeRemaining > 0
                  ? 'text-sky-400 font-bold'
                  : fighter.blackAuraRemaining > 0
                  ? 'text-slate-200 font-bold'
                  : fighter.flooredRemaining > 0
                  ? 'text-cyan-400 font-bold'
                  : fighter.stunRemaining > 0 || debuffs.length > 0
                  ? 'text-yellow-400 font-bold'
                  : fighter.animState === 'ABILITY_3_STANCE'
                  ? 'text-sky-400 font-bold'
                  : 'text-slate-400'
              }
            >
              {statusText}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="text-white font-bold">
              {fighter.hp} / {fighter.maxHp} HP
            </span>
          </div>
        </div>

        {/* Smooth health bar */}
        <div className="relative h-4 w-full bg-slate-900/95 border border-slate-700/80 rounded-sm overflow-hidden">
          <div
            className={`absolute top-0 bottom-0 bg-amber-300/60 ${
              alignRight ? 'right-0' : 'left-0'
            }`}
            style={{ width: `${trailPct}%` }}
          />
          <div
            className={`absolute top-0 bottom-0 transition-[width] duration-75 ${
              alignRight ? 'right-0' : 'left-0'
            } ${
              hpPct > 50
                ? 'bg-emerald-500'
                : hpPct > 25
                ? 'bg-amber-500'
                : 'bg-red-500'
            }`}
            style={{ width: `${hpPct}%` }}
          />
        </div>

        {/* Block Shield Meter */}
        <div
          className={`flex items-center gap-2 ${
            alignRight ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          <div className="relative h-1.5 flex-1 bg-slate-900/95 border border-slate-800 rounded-sm overflow-hidden">
            <div
              className={`absolute top-0 bottom-0 transition-[width] duration-75 ${
                alignRight ? 'right-0' : 'left-0'
              } ${
                fighter.shieldPermanentlyBroken
                  ? 'bg-red-600'
                  : fighter.shieldBroken
                  ? 'bg-amber-500/80'
                  : shieldPct > 40
                  ? 'bg-sky-400'
                  : 'bg-amber-400'
              }`}
              style={{ width: `${fighter.shieldPermanentlyBroken ? 0 : shieldPct}%` }}
            />
          </div>
          <span
            className={`font-mono-tabular text-[10px] font-semibold whitespace-nowrap ${
              fighter.shieldPermanentlyBroken
                ? 'text-red-400'
                : fighter.shieldBroken
                ? 'text-amber-400'
                : 'text-sky-300'
            }`}
          >
            {shieldLabel}
          </span>
        </div>

        {/* Bone Breaker Flow Meter */}
        {isBoneBreaker && (
          <div
            className={`flex items-center gap-2 ${
              alignRight ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            <div className="relative h-1.5 flex-1 bg-slate-900/95 border border-slate-800 rounded-sm overflow-hidden">
              <div
                className={`absolute top-0 bottom-0 transition-[width] duration-75 ${
                  alignRight ? 'right-0' : 'left-0'
                } ${fighter.flow >= 100 ? 'bg-amber-400' : 'bg-slate-300'}`}
                style={{ width: `${Math.max(0, Math.min(100, fighter.flow))}%` }}
              />
            </div>
            <span
              className={`font-mono-tabular text-[10px] font-semibold whitespace-nowrap ${
                fighter.flow >= 100 ? 'text-amber-300' : 'text-slate-300'
              }`}
            >
              FLOW {Math.round(fighter.flow)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function FfaOpponentsBar({
  opponents,
  difficulty,
}: {
  opponents: FighterHudData[];
  difficulty: Difficulty;
}) {
  return (
    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs font-mono-tabular px-1">
        <span className="font-display font-extrabold text-amber-400 tracking-wider text-xs">
          FFA OPPONENTS (3 BOTS)
        </span>
        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300 font-bold border border-slate-700">
          DIFF: {difficulty.toUpperCase()}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        {opponents.map((bot, idx) => {
          const isDead = bot.hp <= 0;
          const hpPct = Math.max(0, Math.min(100, (bot.hp / bot.maxHp) * 100));
          const trailPct = Math.max(0, Math.min(100, (bot.trailHp / bot.maxHp) * 100));
          const isSky = bot.fighterClass === 'sky_assassin';
          const isBoxer = bot.fighterClass === 'boxer';
          const isWrestler = bot.fighterClass === 'wrestler';
          const isBone = bot.fighterClass === 'bone_breaker';
          const isMomentumist = bot.fighterClass === 'momentumist';

          return (
            <div
              key={idx}
              className={`flex items-center gap-2 px-2 py-1 rounded border transition-all ${
                isDead
                  ? 'bg-slate-950/70 border-slate-900 opacity-45'
                  : 'bg-slate-900/90 border-slate-800/90 shadow'
              }`}
            >
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded overflow-hidden border border-slate-700 bg-slate-950 relative shrink-0">
                <ClassPortrait
                  fighterClass={bot.fighterClass}
                  mirrored={true}
                  className="w-full h-full"
                />
                {isDead && (
                  <div className="absolute inset-0 bg-red-950/90 flex items-center justify-center font-bold text-[8px] text-red-300">
                    K.O.
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                <div className="flex items-center justify-between text-[11px] font-mono-tabular leading-tight">
                  <span
                    className={`font-display font-bold truncate ${
                      isDead
                        ? 'text-slate-500 line-through'
                        : isBoxer
                        ? 'text-red-400'
                        : isWrestler
                        ? 'text-blue-400'
                        : isBone
                        ? 'text-slate-300'
                        : isSky
                        ? 'text-purple-400'
                        : isMomentumist
                        ? 'text-sky-400'
                        : 'text-slate-100'
                    }`}
                  >
                    Bot {idx + 1}: {bot.name}
                  </span>
                  <span className={`text-[10px] font-bold ${isDead ? 'text-red-500' : 'text-slate-300'}`}>
                    {isDead ? 'ELIMINATED' : `${Math.ceil(bot.hp)} / ${bot.maxHp} HP`}
                  </span>
                </div>

                <div className="relative h-2 w-full bg-slate-950 rounded-xs overflow-hidden border border-slate-800">
                  <div
                    className="absolute top-0 bottom-0 left-0 bg-amber-500/60 transition-all duration-300"
                    style={{ width: `${trailPct}%` }}
                  />
                  <div
                    className={`absolute top-0 bottom-0 left-0 transition-all duration-75 ${
                      isDead
                        ? 'bg-slate-700'
                        : hpPct > 50
                        ? 'bg-gradient-to-r from-emerald-500 to-green-400'
                        : hpPct > 25
                        ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
                        : 'bg-gradient-to-r from-red-600 to-rose-500'
                    }`}
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AbilityIconGraphic({
  slot,
  fighterClass,
}: {
  slot: AbilitySlot;
  fighterClass: FighterClass;
}) {
  if (slot === 'normal') return <Swords className="w-4 h-4" />;
  if (slot === 'ability1') return <Zap className="w-4 h-4" />;
  if (slot === 'ability2') {
    return fighterClass === 'boxer' ? (
      <Flame className="w-4 h-4" />
    ) : (
      <Swords className="w-4 h-4" />
    );
  }
  if (slot === 'ability3') return <Shield className="w-4 h-4" />;
  return <Sparkles className="w-4 h-4" />;
}

function AbilityButton({
  ability,
  remainingCooldown,
  maxCooldown,
  fighterClass,
  requiresFlooredUnmet,
  requiresFullFlowUnmet,
  isBrokenHandLocked,
  onClick,
}: {
  ability: AbilityMetadata;
  remainingCooldown: number;
  maxCooldown: number;
  fighterClass: FighterClass;
  requiresFlooredUnmet: boolean;
  requiresFullFlowUnmet: boolean;
  isBrokenHandLocked: boolean;
  onClick: () => void;
}) {
  const onCooldown = remainingCooldown > 0.05;
  const isDisabled =
    onCooldown || requiresFlooredUnmet || requiresFullFlowUnmet || isBrokenHandLocked;
  const cdRatio = maxCooldown > 0 ? Math.min(1, remainingCooldown / maxCooldown) : 0;
  const isSpecial = ability.slot === 'special';

  const readyColors = isSpecial
    ? 'border-amber-400 bg-amber-500/18 text-amber-200 hover:bg-amber-500/28'
    : fighterClass === 'boxer'
    ? 'border-red-500/70 bg-red-950/50 text-red-100 hover:bg-red-900/60'
    : fighterClass === 'wrestler'
    ? 'border-blue-500/70 bg-blue-950/50 text-blue-100 hover:bg-blue-900/60'
    : fighterClass === 'bone_breaker'
    ? 'border-slate-500/80 bg-slate-900/85 text-slate-100 hover:bg-slate-800/90'
    : fighterClass === 'sky_assassin'
    ? 'border-purple-500/70 bg-purple-950/50 text-purple-100 hover:bg-purple-900/60'
    : fighterClass === 'momentumist'
    ? 'border-sky-500/70 bg-slate-950/85 text-sky-100 hover:bg-blue-950/75'
    : 'border-emerald-500/70 bg-emerald-950/50 text-emerald-100 hover:bg-emerald-900/60';

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={onClick}
      className={`pointer-events-auto relative overflow-hidden flex items-center gap-2.5 px-3 py-2 rounded-md border text-left transition-colors min-w-[132px] ${
        isDisabled
          ? 'border-slate-800 bg-slate-950/90 text-slate-500 cursor-not-allowed'
          : `${readyColors} cursor-pointer`
      }`}
    >
      {/* Cooldown Sweep Shade */}
      {onCooldown && (
        <div
          className="absolute inset-0 bg-slate-950/75 pointer-events-none origin-bottom"
          style={{ height: `${cdRatio * 100}%`, top: `${(1 - cdRatio) * 100}%` }}
        />
      )}

      <div
        className={`relative z-10 w-8 h-8 rounded-sm flex items-center justify-center shrink-0 ${
          isDisabled
            ? 'bg-slate-900 text-slate-600'
            : isSpecial
            ? 'bg-amber-500 text-slate-950'
            : fighterClass === 'boxer'
            ? 'bg-red-600 text-white'
            : fighterClass === 'wrestler'
            ? 'bg-blue-600 text-white'
            : fighterClass === 'bone_breaker'
            ? 'bg-slate-700 text-white'
            : fighterClass === 'sky_assassin'
            ? 'bg-purple-600 text-white'
            : fighterClass === 'momentumist'
            ? 'bg-gradient-to-br from-blue-600 to-slate-900 text-white border border-sky-400/40'
            : 'bg-emerald-600 text-white'
        }`}
      >
        <AbilityIconGraphic slot={ability.slot} fighterClass={fighterClass} />
      </div>

      <div className="relative z-10 flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-xs font-bold truncate">{ability.name}</span>
          <span className="font-mono-tabular text-[11px] font-semibold opacity-80">
            [{ability.keyLabel}]
          </span>
        </div>
        <div className="font-mono-tabular text-[11px] mt-0.5 truncate">
          {isBrokenHandLocked ? (
            <span className="text-red-400 font-bold">Broken Hand</span>
          ) : onCooldown ? (
            <span className="text-amber-400 font-bold">
              {remainingCooldown >= 10
                ? `${Math.ceil(remainingCooldown)}s`
                : `${remainingCooldown.toFixed(1)}s`}
            </span>
          ) : requiresFlooredUnmet ? (
            <span className="text-cyan-400/80 font-semibold">Needs Floored</span>
          ) : requiresFullFlowUnmet ? (
            <span className="text-slate-300 font-semibold">Needs 100% Flow</span>
          ) : (
            <span className="opacity-85">
              {ability.damageText}
              {ability.effectBadge ? ` · ${ability.effectBadge}` : ''}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

export function CombatHud({
  hud,
  difficulty,
  localSlot = 'p1',
  localNames,
  muted,
  onToggleMute,
  onPause,
  onLeave,
  onTriggerAbility,
  onSkipReplay,
  onSetDummyBehavior,
  onToggleInstantCooldowns,
  onResetCooldowns,
  onResetDummy,
}: CombatHudProps) {
  const isLocal = hud.mode === 'local';
  const myFighter = isLocal && localSlot === 'p2' ? hud.p2 : hud.p1;
  const oppFighter = isLocal && localSlot === 'p2' ? hud.p1 : hud.p2;
  const myDef = CLASS_DEFINITIONS[myFighter.fighterClass];
  const isReplay = hud.phase === 'KO_REPLAY';
  const isPractice = hud.practice.enabled;
  const opponentFloored = oppFighter.flooredRemaining > 0.05;

  const p1Sublabel = isLocal
    ? `${localNames?.p1 || 'Player 1'} · ${localSlot === 'p1' ? 'YOU' : 'OPPONENT'}`
    : 'Player 1 · YOU';

  const dummySublabel =
    hud.practice.dummyBehavior === 'idle'
      ? 'IDLE DUMMY'
      : hud.practice.dummyBehavior === 'blocking'
      ? 'BLOCKING DUMMY'
      : 'ATTACKING DUMMY';

  const p2Sublabel = isLocal
    ? `${localNames?.p2 || 'Player 2'} · ${localSlot === 'p2' ? 'YOU' : 'OPPONENT'}`
    : isPractice
    ? dummySublabel
    : `${difficulty.toUpperCase()} BOT`;

  return (
    <>
      {/* Top Fighting Game HUD */}
      <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 px-4 sm:px-6 pt-3 sm:pt-4">
        {isReplay ? (
          <div className="max-w-[1360px] mx-auto flex items-center justify-between gap-4 pt-1">
            <div className="bg-slate-950/88 border border-amber-500/60 rounded-sm px-3.5 py-1.5 shadow-lg">
              <div className="flex items-center gap-2.5">
                <span className="font-display text-base sm:text-lg font-extrabold tracking-wider text-amber-400">
                  FINISHER REPLAY
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="font-mono-tabular text-xs font-semibold text-slate-300">
                  0.4x SLOW-MO
                </span>
              </div>
              <div className="mt-1.5 h-1 w-44 sm:w-56 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-75"
                  style={{ width: `${Math.round(hud.replayProgress * 100)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={onSkipReplay}
              className="pointer-events-auto px-3.5 py-1.5 rounded-sm bg-slate-950/90 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer"
            >
              Skip Replay [Space]
            </button>
          </div>
        ) : (
          <div className="max-w-[1360px] mx-auto flex items-start justify-between gap-3 sm:gap-6">
            <HealthHeaderBar fighter={hud.p1} sublabel={p1Sublabel} alignRight={false} />

            {/* Center Match Timer & Controls */}
            <div className="flex flex-col items-center shrink-0 px-1">
              <div
                className={`bg-slate-950/90 border rounded-md px-4 py-1.5 text-center shadow-lg ${
                  isPractice ? 'border-sky-500/60' : 'border-slate-700/80'
                }`}
              >
                <div className="font-mono-tabular text-2xl sm:text-3xl font-bold leading-none text-white">
                  {isPractice
                    ? '∞'
                    : hud.mode === 'ffa'
                    ? `${Math.floor(hud.timerSeconds / 60)}:${String(
                        hud.timerSeconds % 60
                      ).padStart(2, '0')}`
                    : String(hud.timerSeconds).padStart(3, '0')}
                </div>
                <div
                  className={`text-[11px] mt-1 whitespace-nowrap ${
                    isPractice ? 'text-sky-400 font-semibold' : 'text-slate-400'
                  }`}
                >
                  {isPractice ? 'Practice' : 'Time'}
                </div>
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5 mt-2">
                <button
                  type="button"
                  onClick={onPause}
                  title="Pause (Esc / P)"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-[11px] font-semibold text-slate-200 hover:text-white whitespace-nowrap transition-colors cursor-pointer"
                >
                  <Pause className="w-3 h-3" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  title={muted ? 'Unmute Audio' : 'Mute Audio'}
                  className="p-1.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onLeave}
                  title={isPractice ? 'Leave Training Area' : 'Leave Fight'}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900/90 hover:bg-red-950/90 border border-slate-700 hover:border-red-700/80 text-[11px] font-semibold text-slate-200 hover:text-red-200 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Leave</span>
                </button>
              </div>
            </div>

            {hud.mode === 'ffa' && hud.ffaOpponents ? (
              <FfaOpponentsBar
                opponents={hud.ffaOpponents}
                difficulty={difficulty}
              />
            ) : (
              <HealthHeaderBar
                fighter={hud.p2}
                sublabel={p2Sublabel}
                alignRight={true}
              />
            )}
          </div>
        )}

        {/* Practice Mode Combo & Dummy Control Strip */}
        {isPractice && !isReplay && (
          <div className="max-w-[1360px] mx-auto mt-2.5 flex flex-wrap items-center justify-between gap-2.5 bg-slate-950/88 border border-slate-800/95 rounded-md px-3.5 py-2 backdrop-blur-xs shadow-lg">
            {/* Live Combo & Damage Stats */}
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular">
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] text-slate-400">COMBO</span>
                <span
                  className={`font-bold text-sm ${
                    hud.practice.comboHits > 0 ? 'text-amber-400' : 'text-slate-200'
                  }`}
                >
                  {hud.practice.comboHits} HIT{hud.practice.comboHits === 1 ? '' : 'S'} ·{' '}
                  {hud.practice.comboDamage} DMG
                </span>
              </div>
              <span aria-hidden="true" className="text-slate-700">
                |
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] text-slate-400">LAST HIT</span>
                <span className="text-white font-semibold">
                  {hud.practice.lastHitDamage} DMG
                </span>
              </div>
              <span aria-hidden="true" className="text-slate-700 hidden sm:inline">
                |
              </span>
              <div className="hidden sm:flex items-baseline gap-1.5">
                <span className="text-[11px] text-slate-400">BEST</span>
                <span className="text-sky-300 font-semibold">
                  {hud.practice.bestComboDamage} DMG ({hud.practice.bestComboHits})
                </span>
              </div>
              <span aria-hidden="true" className="text-slate-700 hidden md:inline">
                |
              </span>
              <div className="hidden md:flex items-baseline gap-1.5">
                <span className="text-[11px] text-slate-400">TOTAL</span>
                <span className="text-slate-200 font-semibold">
                  {hud.practice.totalDamage} DMG
                </span>
              </div>
            </div>

            {/* Dummy Behavior & Cooldown Controls */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 bg-slate-900 border border-slate-800 rounded-sm">
                {(['idle', 'blocking', 'attacking'] as DummyBehavior[]).map((b) => {
                  const active = hud.practice.dummyBehavior === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => onSetDummyBehavior(b)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {b === 'idle'
                        ? 'Idle Dummy'
                        : b === 'blocking'
                        ? 'Blocking'
                        : 'Attacking'}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onToggleInstantCooldowns}
                className={`px-2.5 py-1 rounded-sm border text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  hud.practice.instantCooldowns
                    ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                }`}
              >
                {hud.practice.instantCooldowns ? 'Instant CD: ON' : 'Instant CD: OFF'}
              </button>

              <button
                type="button"
                onClick={onResetCooldowns}
                title="Reset All Cooldowns (C)"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold text-slate-200 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Zap className="w-3 h-3 text-sky-400" />
                <span>Reset CDs [C]</span>
              </button>

              <button
                type="button"
                onClick={onResetDummy}
                title="Reset Dummy & Positions (R)"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold text-slate-200 whitespace-nowrap transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 text-slate-300" />
                <span>Reset [R]</span>
              </button>

              <button
                type="button"
                onClick={onLeave}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-red-800/70 bg-red-950/60 hover:bg-red-900/80 text-[11px] font-semibold text-red-100 whitespace-nowrap transition-colors cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                <span>Leave Training</span>
              </button>
            </div>
          </div>
        )}

        {/* Combat Event Toast */}
        {hud.eventToast && (
          <div className="max-w-md mx-auto mt-2 text-center">
            <span
              key={hud.eventToast.id}
              className="inline-block font-display text-lg font-bold tracking-wider px-3 py-0.5 rounded-sm bg-slate-950/85 border border-slate-800"
              style={{ color: hud.eventToast.color }}
            >
              {hud.eventToast.text}
            </span>
          </div>
        )}
      </header>

      {/* Center Match Banner (READY / FIGHT / KNOCKOUT) */}
      {hud.bannerText && hud.phase !== 'FINISHED' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-4">
          <div key={hud.bannerText} className="animate-arcade-pop text-center select-none">
            <div className="font-display text-6xl sm:text-8xl font-extrabold italic tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)]">
              {hud.bannerText}
            </div>
            {hud.bannerSubtext && (
              <div className="font-display text-xl sm:text-2xl font-bold tracking-wider text-amber-400 mt-1">
                {hud.bannerSubtext}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Ability & Movement Strip (hidden during Finisher Replay so close-up stays clear) */}
      {!isReplay && (
        <footer className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 px-4 pb-3">
          <div className="max-w-[1220px] mx-auto flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {myDef.abilities.map((ab) => (
                <AbilityButton
                  key={ab.slot}
                  ability={ab}
                  remainingCooldown={myFighter.cooldowns[ab.slot]}
                  maxCooldown={myFighter.maxCooldowns[ab.slot]}
                  fighterClass={myFighter.fighterClass}
                  requiresFlooredUnmet={
                    myFighter.fighterClass === 'wrestler' &&
                    ab.slot === 'special' &&
                    !opponentFloored
                  }
                  requiresFullFlowUnmet={
                    myFighter.fighterClass === 'bone_breaker' &&
                    ab.slot === 'special' &&
                    myFighter.flow < 100
                  }
                  isBrokenHandLocked={myFighter.brokenHandAbilities.includes(ab.slot)}
                  onClick={() => onTriggerAbility(ab.slot)}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-slate-300 bg-slate-950/80 border border-slate-800/90 rounded-md px-3 py-1.5 backdrop-blur-xs">
              <span>
                <strong className="text-white">A / D</strong> or{' '}
                <strong className="text-white">Arrows</strong> Move
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>
                <strong className="text-white">W / Up</strong> Jump
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>
                <strong className="text-white">S</strong> Crouch
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>
                <strong className="text-white">F / Down</strong> Block
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>
                <strong className="text-white">Q / Left Click</strong> Attack
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>
                <strong className="text-white">1 / 2 / 3 / 4</strong> Abilities
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>
                <strong className="text-white">Shift</strong> Dodge
              </span>
              {isPractice && (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span>
                    <strong className="text-sky-300">C</strong> Reset Cooldowns
                  </span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span>
                    <strong className="text-sky-300">R</strong> Reset Dummy
                  </span>
                </>
              )}
            </div>
          </div>
        </footer>
      )}
    </>
  );
}
