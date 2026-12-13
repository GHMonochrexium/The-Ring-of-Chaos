import { ArrowLeft, Swords } from 'lucide-react';
import {
  CLASS_DEFINITIONS,
  DIFFICULTY_CONFIGS,
  Difficulty,
  FighterClass,
} from '../game/types';
import { ClassPortrait } from './ClassPortrait';
import { ClassPreviewCanvas } from './ClassPreviewCanvas';

interface SetupScreenProps {
  p1Class: FighterClass;
  p2Class: FighterClass;
  difficulty: Difficulty;
  onSelectP1: (c: FighterClass) => void;
  onSelectP2: (c: FighterClass) => void;
  onSelectDifficulty: (d: Difficulty) => void;
  onBack: () => void;
  onStartFight: () => void;
}

const CLASSES: FighterClass[] = ['boxer', 'karate'];

export function SetupScreen({
  p1Class,
  p2Class,
  difficulty,
  onSelectP1,
  onSelectP2,
  onSelectDifficulty,
  onBack,
  onStartFight,
}: SetupScreenProps) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/86 backdrop-blur-xs p-4 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-6xl bg-slate-900/95 border border-slate-800 rounded-lg shadow-2xl p-5 sm:p-7">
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
                Match Setup
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Choose AI difficulty and select your fighting class
              </p>
            </div>
          </div>

          {/* Opponent Class Selector */}
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400 whitespace-nowrap">
              AI Opponent Class:
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-md">
              {CLASSES.map((cid) => (
                <button
                  key={cid}
                  type="button"
                  onClick={() => onSelectP2(cid)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                    p2Class === cid
                      ? cid === 'boxer'
                        ? 'bg-red-600 text-white'
                        : 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {CLASS_DEFINITIONS[cid].name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Difficulty Selection */}
        <div className="py-5 border-b border-slate-800">
          <div className="text-xs font-semibold text-amber-400 mb-3">
            1. Select AI Opponent Difficulty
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
        </div>

        {/* Class Selection with Separate 2D Character Previews */}
        <div className="py-5">
          <div className="text-xs font-semibold text-amber-400 mb-3">
            2. Select Your Class
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {CLASSES.map((cid) => {
              const def = CLASS_DEFINITIONS[cid];
              const selected = p1Class === cid;
              const isBoxer = cid === 'boxer';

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
                  className={`rounded-md border p-4 transition-colors cursor-pointer ${
                    selected
                      ? isBoxer
                        ? 'border-red-500 bg-slate-800/80'
                        : 'border-emerald-500 bg-slate-800/80'
                      : 'border-slate-800 bg-slate-950/65 hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row gap-4">
                    {/* Live 2D Animated Preview Canvas + Art Thumbnail */}
                    <div className="w-full sm:w-44 shrink-0 flex flex-col gap-2">
                      <div className="h-40 rounded-md overflow-hidden border border-slate-700/80 bg-slate-950">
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
                        {def.abilities.slice(1).map((ab) => (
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
                                    : 'text-emerald-400 font-semibold'
                                }
                              >
                                {ab.damageText}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {ab.cooldown}s CD
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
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
            Matchup:{' '}
            <strong className="text-white">{CLASS_DEFINITIONS[p1Class].name}</strong>{' '}
            vs{' '}
            <strong className="text-white">
              {CLASS_DEFINITIONS[p2Class].name} ({difficulty.toUpperCase()} BOT)
            </strong>{' '}
            · 250 HP Each
          </div>
          <button
            type="button"
            onClick={onStartFight}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Swords className="w-4 h-4" />
            <span>ENTER ARENA</span>
          </button>
        </div>
      </div>
    </div>
  );
}
