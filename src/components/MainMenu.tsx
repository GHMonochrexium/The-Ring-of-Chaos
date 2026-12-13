import { BookOpen, Play, Settings } from 'lucide-react';

interface MainMenuProps {
  onPlay: () => void;
  onHowToPlay: () => void;
  onSettings: () => void;
}

export function MainMenu({ onPlay, onHowToPlay, onSettings }: MainMenuProps) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 bg-gradient-to-r from-slate-950/88 via-slate-950/55 to-slate-950/35">
      {/* Top quiet header label */}
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span className="font-medium tracking-wide text-amber-400">
          2D Side-View Championship Fighter
        </span>
        <span className="text-slate-400 hidden sm:inline">
          Boxer &amp; Karate · 3 AI Difficulties
        </span>
      </div>

      {/* Main Title & Primary Navigation */}
      <div className="max-w-xl my-auto">
        <h1 className="font-display text-6xl sm:text-7xl font-extrabold italic tracking-tight text-white leading-[0.95] drop-shadow-[0_6px_24px_rgba(0,0,0,0.8)]">
          Iron Ring
          <br />
          Championship
        </h1>
        <p className="text-sm sm:text-base text-slate-300 mt-4 max-w-md leading-relaxed">
          Master crisp 2D strikes, timed counters, and devastating special techniques in fast side-view arcade bouts.
        </p>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mt-8">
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
        <span>Boxer: Left Hook · Boxer Barrage · Punching Counter · Knockout</span>
        <span aria-hidden="true" className="text-slate-600">
          ·
        </span>
        <span>Karate: Karate Kick · Knife Strike · Counter Kick · Enragement</span>
      </div>
    </div>
  );
}
