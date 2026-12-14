import { Loader2, Users, X } from 'lucide-react';
import { CLASS_DEFINITIONS, FighterClass } from '../game/types';
import { ClassPortrait } from './ClassPortrait';

interface LocalSearchOverlayProps {
  playerClass: FighterClass;
  playerName: string;
  searchingCount: number;
  onlineCount: number;
  connected: boolean;
  onCancel: () => void;
}

export function LocalSearchOverlay({
  playerClass,
  playerName,
  searchingCount,
  onlineCount,
  connected,
  onCancel,
}: LocalSearchOverlayProps) {
  const def = CLASS_DEFINITIONS[playerClass];

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/86 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-lg p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="font-display text-2xl font-extrabold text-white leading-none">
                Local Matchmaking
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Searching for an opponent currently playing and searching for a local match
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel Local Match Search"
            className="p-2 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Matchup Preview Cards */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-6">
          {/* Local Player */}
          <div className="flex flex-col items-center text-center p-3.5 rounded-md bg-slate-950/80 border border-emerald-500/50">
            <div className="w-16 h-16 rounded-md overflow-hidden border border-slate-700 bg-slate-900 mb-2">
              <ClassPortrait fighterClass={playerClass} className="w-full h-full" />
            </div>
            <div className="text-xs font-semibold text-emerald-400 truncate max-w-full">
              {playerName || 'Fighter'} (YOU)
            </div>
            <div className="font-display text-xl font-bold text-white mt-0.5">
              {def.name}
            </div>
          </div>

          <div className="font-display text-2xl font-extrabold italic text-slate-500">
            VS
          </div>

          {/* Searching Opponent Slot */}
          <div className="flex flex-col items-center text-center p-3.5 rounded-md bg-slate-950/60 border border-slate-800 border-dashed">
            <div className="w-16 h-16 rounded-md border border-slate-700/80 bg-slate-900/90 flex items-center justify-center mb-2">
              <Loader2 className="w-7 h-7 text-emerald-400 animate-spin" />
            </div>
            <div className="text-xs font-semibold text-slate-300">
              {connected ? 'Searching...' : 'Connecting...'}
            </div>
            <div className="font-display text-lg font-bold text-slate-400 mt-0.5">
              Waiting for Rival
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 pt-4 border-t border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400 bg-slate-950/70 border border-slate-800/80 rounded-md px-3.5 py-2">
            <span>Players Searching Local:</span>
            <span className="font-mono-tabular font-bold text-emerald-400">
              {searchingCount} ({onlineCount} Online)
            </span>
          </div>

          <p className="text-[11px] text-slate-400 text-center">
            Tip: Open the game in another tab or share the app link with a friend and have them select <strong className="text-white">Local</strong> to pair up immediately.
          </p>

          <button
            type="button"
            onClick={onCancel}
            className="w-full py-2.5 px-4 rounded-md bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            Cancel Search
          </button>
        </div>
      </div>
    </div>
  );
}
