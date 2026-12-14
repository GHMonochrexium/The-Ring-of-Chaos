import { BookOpen, Play, Settings, Target, Users } from 'lucide-react';

interface MainMenuProps {
  onPlay: () => void;
  onLocal: () => void;
  onPractice: () => void;
  onHowToPlay: () => void;
  onSettings: () => void;
}

export function MainMenu({
  onPlay,
  onLocal,
  onPractice,
  onHowToPlay,
  onSettings,
}: MainMenuProps) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 bg-gradient-to-r from-slate-950/88 via-slate-950/55 to-slate-950/35">
      {/* Top quiet header label */}
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span className="font-medium tracking-wide text-amber-400">
          2D Side-View Championship Fighter
        </span>
        <span className="text-slate-400 hidden sm:inline">
          Boxer, Karate, Wrestler, Bone Breaker, Sky Assassin &amp; Momentumist · 1v1, Local 2P, 4-Way FFA &amp; Practice
        </span>
      </div>

      {/* Main Title & Primary Navigation */}
      <div className="max-w-2xl my-auto">
        <h1 className="font-display text-6xl sm:text-7xl font-extrabold italic tracking-tight text-white leading-[0.95] drop-shadow-[0_6px_24px_rgba(0,0,0,0.8)]">
          Iron Ring
          <br />
          Championship
        </h1>
        <p className="text-sm sm:text-base text-slate-300 mt-4 max-w-md leading-relaxed">
          Master crisp 2D strikes, timed counters, and devastating special techniques in fast side-view arcade bouts or lab combos in Practice.
        </p>

        <div className="flex flex-wrap items-center gap-3 mt-8">
          <button
            type="button"
            onClick={onPlay}
            className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm tracking-wide whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-lg"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>PLAY</span>
          </button>

          <button
            type="button"
            onClick={onLocal}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm tracking-wide whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-lg"
          >
            <Users className="w-4 h-4" />
            <span>LOCAL 2P</span>
          </button>

          <button
            type="button"
            onClick={onPractice}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm tracking-wide whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-lg"
          >
            <Target className="w-4 h-4" />
            <span>PRACTICE</span>
          </button>

          <button
            type="button"
            onClick={onHowToPlay}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>HOW TO PLAY</span>
          </button>

          <button
            type="button"
            onClick={onSettings}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            <span>SETTINGS</span>
          </button>
        </div>
      </div>

      {/* Bottom quiet summary */}
      <div className="text-xs text-slate-400 flex flex-wrap items-center gap-3">
        <span>Boxer: Left Hook · Barrage · Counter · Knockout</span>
        <span aria-hidden="true" className="text-slate-600">
          ·
        </span>
        <span>Karate: Kick · Knife Strike · Counter · Enragement</span>
        <span aria-hidden="true" className="text-slate-600">
          ·
        </span>
        <span>Wrestler: Skydive · Headlock · Hold Off · Final Execution</span>
        <span aria-hidden="true" className="text-slate-600">
          ·
        </span>
        <span>Bone Breaker: Neck Hold · Hand Break · Flow · Sinister Judgement</span>
        <span aria-hidden="true" className="text-slate-600">
          ·
        </span>
        <span>Sky Assassin: Aerial · Air Dash · Sky Teleport · Sneakish Dagger</span>
        <span aria-hidden="true" className="text-slate-600">
          ·
        </span>
        <span>Momentumist: Charge · Momentumal Dash · Human Treadmill · Obliteration Ram</span>
      </div>
    </div>
  );
}
