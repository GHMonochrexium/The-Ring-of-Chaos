import { useState } from 'react';
import { CLASS_DEFINITIONS, FighterClass } from '../game/types';

interface ClassPortraitProps {
  fighterClass: FighterClass;
  mirrored?: boolean;
  className?: string;
}

export function ClassPortrait({
  fighterClass,
  mirrored = false,
  className = '',
}: ClassPortraitProps) {
  const [failed, setFailed] = useState(false);
  const def = CLASS_DEFINITIONS[fighterClass];

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br ${
          fighterClass === 'boxer'
            ? 'from-red-950 via-slate-900 to-amber-950/60'
            : fighterClass === 'wrestler'
            ? 'from-blue-950 via-slate-900 to-slate-950'
            : fighterClass === 'bone_breaker'
            ? 'from-slate-950 via-zinc-900 to-slate-900'
            : fighterClass === 'sky_assassin'
            ? 'from-purple-950 via-slate-900 to-slate-950'
            : fighterClass === 'momentumist'
            ? 'from-blue-950 via-slate-950 to-sky-950/80'
            : 'from-emerald-950 via-slate-900 to-slate-950'
        } text-slate-200 ${className}`}
      >
        <span className="font-display text-sm font-bold tracking-wide">
          {def.name}
        </span>
      </div>
    );
  }

  return (
    <img
      src={def.portraitUrl}
      alt={def.name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover select-none ${mirrored ? '-scale-x-100' : ''} ${className}`}
    />
  );
}
