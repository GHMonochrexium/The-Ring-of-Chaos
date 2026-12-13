import {
  Flame,
  Pause,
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
  FighterHudData,
  HudSnapshot,
} from '../game/types';
import { ClassPortrait } from './ClassPortrait';

interface CombatHudProps {
  hud: HudSnapshot;
  difficulty: Difficulty;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onTriggerAbility: (slot: AbilitySlot) => void;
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

  const statusText =
    fighter.enragedRemaining > 0
      ? `ENRAGED ${fighter.enragedRemaining.toFixed(1)}s`
      : fighter.stunRemaining > 0
      ? `STUNNED ${fighter.stunRemaining.toFixed(1)}s`
      : fighter.animState === 'ABILITY_3_STANCE'
      ? 'COUNTER TIMING'
      : fighter.animState === 'BLOCK'
      ? 'BLOCKING'
      : 'READY';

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
                isBoxer ? 'text-red-400' : 'text-slate-100'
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
                  : fighter.stunRemaining > 0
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
      </div>
    </div>
  );
}

function AbilityIconGraphic({
  slot,
  isBoxer,
}: {
  slot: AbilitySlot;
  isBoxer: boolean;
}) {
  if (slot === 'normal') return <Swords className="w-4 h-4" />;
  if (slot === 'ability1') return <Zap className="w-4 h-4" />;
  if (slot === 'ability2') return isBoxer ? <Flame className="w-4 h-4" /> : <Swords className="w-4 h-4" />;
  if (slot === 'ability3') return <Shield className="w-4 h-4" />;
  return <Sparkles className="w-4 h-4" />;
}

function AbilityButton({
  ability,
  remainingCooldown,
  maxCooldown,
  isBoxer,
  onClick,
}: {
  ability: AbilityMetadata;
  remainingCooldown: number;
  maxCooldown: number;
  isBoxer: boolean;
  onClick: () => void;
}) {
  const onCooldown = remainingCooldown > 0.05;
  const cdRatio = maxCooldown > 0 ? Math.min(1, remainingCooldown / maxCooldown) : 0;
  const isSpecial = ability.slot === 'special';

  const readyColors = isSpecial
    ? 'border-amber-400 bg-amber-500/18 text-amber-200 hover:bg-amber-500/28'
    : isBoxer
    ? 'border-red-500/70 bg-red-950/50 text-red-100 hover:bg-red-900/60'
    : 'border-emerald-500/70 bg-emerald-950/50 text-emerald-100 hover:bg-emerald-900/60';

  return (
    <button
      type="button"
      disabled={onCooldown}
      onClick={onClick}
      className={`pointer-events-auto relative overflow-hidden flex items-center gap-2.5 px-3 py-2 rounded-md border text-left transition-colors min-w-[132px] ${
        onCooldown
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
          onCooldown
            ? 'bg-slate-900 text-slate-600'
            : isSpecial
            ? 'bg-amber-500 text-slate-950'
            : isBoxer
            ? 'bg-red-600 text-white'
            : 'bg-emerald-600 text-white'
        }`}
      >
        <AbilityIconGraphic slot={ability.slot} isBoxer={isBoxer} />
      </div>

      <div className="relative z-10 flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-xs font-bold truncate">{ability.name}</span>
          <span className="font-mono-tabular text-[11px] font-semibold opacity-80">
            [{ability.keyLabel}]
          </span>
        </div>
        <div className="font-mono-tabular text-[11px] mt-0.5 truncate">
          {onCooldown ? (
            <span className="text-amber-400 font-bold">
              {remainingCooldown >= 10
                ? `${Math.ceil(remainingCooldown)}s`
                : `${remainingCooldown.toFixed(1)}s`}
            </span>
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
  muted,
  onToggleMute,
  onPause,
  onTriggerAbility,
}: CombatHudProps) {
  const p1Def = CLASS_DEFINITIONS[hud.p1.fighterClass];
  const isBoxer = hud.p1.fighterClass === 'boxer';

  return (
    <>
      {/* Top Fighting Game HUD */}
      <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 px-4 sm:px-6 pt-3 sm:pt-4">
        <div className="max-w-[1360px] mx-auto flex items-start justify-between gap-3 sm:gap-6">
          <HealthHeaderBar fighter={hud.p1} sublabel="Player 1 · YOU" alignRight={false} />

          {/* Center Match Timer & Controls */}
          <div className="flex flex-col items-center shrink-0 px-1">
            <div className="bg-slate-950/90 border border-slate-700/80 rounded-md px-4 py-1.5 text-center shadow-lg">
              <div className="font-mono-tabular text-2xl sm:text-3xl font-bold leading-none text-white">
                {String(hud.timerSeconds).padStart(3, '0')}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 whitespace-nowrap">
                Time
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5 mt-2">
              <button
                type="button"
                onClick={onPause}
                title="Pause (Esc)"
                className="p-1.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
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
            </div>
          </div>

          <HealthHeaderBar
            fighter={hud.p2}
            sublabel={`${difficulty.toUpperCase()} BOT`}
            alignRight={true}
          />
        </div>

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

      {/* Bottom Ability & Movement Strip */}
      <footer className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 px-4 pb-3">
        <div className="max-w-[1220px] mx-auto flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {p1Def.abilities.map((ab) => (
              <AbilityButton
                key={ab.slot}
                ability={ab}
                remainingCooldown={hud.p1.cooldowns[ab.slot]}
                maxCooldown={hud.p1.maxCooldowns[ab.slot]}
                isBoxer={isBoxer}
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
              <strong className="text-white">E / Down</strong> Block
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
          </div>
        </div>
      </footer>
    </>
  );
}
