import { Volume2, VolumeX, X } from 'lucide-react';
import { AudioSettings } from '../game/types';

interface SettingsModalProps {
  settings: AudioSettings;
  onUpdate: (next: Partial<AudioSettings>) => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onUpdate,
  onClose,
}: SettingsModalProps) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/82 backdrop-blur-xs p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-lg shadow-2xl p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h2 className="font-display text-3xl font-bold text-white">
              Settings
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Audio, music, and combat visual preferences
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="p-2 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col gap-5 py-6">
          {/* Mute All Audio */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-white">Master Audio</div>
              <div className="text-xs text-slate-400">
                Mute or enable all sound effects and music
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdate({ muted: !settings.muted })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                settings.muted
                  ? 'bg-red-950/80 border border-red-700 text-red-200'
                  : 'bg-emerald-950/80 border border-emerald-700 text-emerald-200'
              }`}
            >
              {settings.muted ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Muted</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Active</span>
                </>
              )}
            </button>
          </div>

          {/* Sound Effects Volume */}
          <div>
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="font-medium text-white">Sound Effects</span>
              <span className="font-mono-tabular text-xs text-slate-300">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.sfxVolume * 100)}
              onChange={(e) =>
                onUpdate({ sfxVolume: Number(e.target.value) / 100 })
              }
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          {/* Background Music Volume */}
          <div>
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="font-medium text-white">Background Music</span>
              <span className="font-mono-tabular text-xs text-slate-300">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.musicVolume * 100)}
              onChange={(e) =>
                onUpdate({ musicVolume: Number(e.target.value) / 100 })
              }
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          {/* Screen Shake Toggle */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <div>
              <div className="text-sm font-medium text-white">Screen Shake</div>
              <div className="text-xs text-slate-400">
                Camera impact shake on heavy strikes and specials
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdate({ screenShake: !settings.screenShake })}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                settings.screenShake
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {settings.screenShake ? 'Enabled' : 'Disabled'}
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm whitespace-nowrap transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
