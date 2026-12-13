import { useCallback, useEffect, useRef, useState } from 'react';
import { CombatHud } from './components/CombatHud';
import { CombatModal } from './components/CombatModal';
import { HowToPlayModal } from './components/HowToPlayModal';
import { MainMenu } from './components/MainMenu';
import { SettingsModal } from './components/SettingsModal';
import { SetupScreen } from './components/SetupScreen';
import { audioEngine } from './game/audio';
import { CombatEngine } from './game/combatEngine';
import {
  ARENA_BG_URL,
  AbilitySlot,
  AudioSettings,
  Difficulty,
  DummyBehavior,
  FighterClass,
  FighterInput,
  GameMode,
  HudSnapshot,
  ScreenView,
} from './game/types';

const SETTINGS_STORAGE_KEY = 'iron_ring_audio_settings_v1';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<CombatEngine>(new CombatEngine());
  const arenaImgRef = useRef<HTMLImageElement | null>(null);
  const arenaLoadedRef = useRef(false);

  const [screen, setScreen] = useState<ScreenView>('MAIN_MENU');
  const [showSettingsOverlay, setShowSettingsOverlay] = useState(false);

  const [mode, setMode] = useState<GameMode>('versus');
  const [p1Class, setP1Class] = useState<FighterClass>('boxer');
  const [p2Class, setP2Class] = useState<FighterClass>('karate');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [dummyBehavior, setDummyBehavior] = useState<DummyBehavior>('idle');

  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<AudioSettings>;
        const merged = audioEngine.updateSettings(parsed);
        engineRef.current.setScreenShake(merged.screenShake);
        return merged;
      }
    } catch {
      // Ignore storage errors
    }
    return audioEngine.getSettings();
  });

  const [hud, setHud] = useState<HudSnapshot>(() =>
    engineRef.current.getHudSnapshot()
  );

  const keysRef = useRef<Set<string>>(new Set());
  const queuedRef = useRef({
    normalAttack: false,
    ability1: false,
    ability2: false,
    ability3: false,
    special: false,
    dodge: false,
  });

  // Preload 2D boxing arena backdrop
  useEffect(() => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      arenaLoadedRef.current = true;
    };
    img.onerror = () => {
      arenaLoadedRef.current = false;
    };
    img.src = ARENA_BG_URL;
    arenaImgRef.current = img;
  }, []);

  const updateSettings = useCallback((next: Partial<AudioSettings>) => {
    const updated = audioEngine.updateSettings(next);
    engineRef.current.setScreenShake(updated.screenShake);
    setAudioSettings(updated);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSelectP1 = useCallback(
    (cls: FighterClass) => {
      setP1Class(cls);
      if (cls === p2Class) {
        setP2Class(
          cls === 'boxer'
            ? 'karate'
            : cls === 'karate'
            ? 'wrestler'
            : cls === 'wrestler'
            ? 'bone_breaker'
            : cls === 'bone_breaker'
            ? 'sky_assassin'
            : 'boxer'
        );
      }
    },
    [p2Class]
  );

  const handleStartFight = useCallback(() => {
    queuedRef.current = {
      normalAttack: false,
      ability1: false,
      ability2: false,
      ability3: false,
      special: false,
      dodge: false,
    };
    audioEngine.startMusic();
    if (mode === 'practice') {
      engineRef.current.startPractice(p1Class, p2Class, dummyBehavior);
    } else {
      engineRef.current.startMatch(p1Class, p2Class, difficulty, mode);
    }
    setScreen('COMBAT');
    setShowSettingsOverlay(false);
    setHud(engineRef.current.getHudSnapshot());
  }, [mode, p1Class, p2Class, difficulty, dummyBehavior]);

  const clearHeldInputs = useCallback(() => {
    keysRef.current.clear();
    queuedRef.current = {
      normalAttack: false,
      ability1: false,
      ability2: false,
      ability3: false,
      special: false,
      dodge: false,
    };
  }, []);

  const handleReturnMainMenu = useCallback(() => {
    clearHeldInputs();
    engineRef.current.startDemoMode();
    setShowSettingsOverlay(false);
    setScreen('MAIN_MENU');
    setHud(engineRef.current.getHudSnapshot());
  }, [clearHeldInputs]);

  const handleReturnSetup = useCallback(() => {
    clearHeldInputs();
    engineRef.current.startDemoMode();
    setShowSettingsOverlay(false);
    setScreen('SETUP');
    setHud(engineRef.current.getHudSnapshot());
  }, [clearHeldInputs]);

  const handleChangeDummyBehavior = useCallback((b: DummyBehavior) => {
    setDummyBehavior(b);
    engineRef.current.setDummyBehavior(b);
    setHud(engineRef.current.getHudSnapshot());
  }, []);

  const handleToggleInstantCooldowns = useCallback(() => {
    engineRef.current.setInstantCooldowns(!engineRef.current.instantCooldowns);
    setHud(engineRef.current.getHudSnapshot());
  }, []);

  const handleResetPracticeCooldowns = useCallback(() => {
    engineRef.current.resetPracticeCooldowns();
    setHud(engineRef.current.getHudSnapshot());
  }, []);

  const handleResetPracticeDummy = useCallback(() => {
    engineRef.current.resetPracticeDummy();
    setHud(engineRef.current.getHudSnapshot());
  }, []);

  const handleTogglePause = useCallback(() => {
    if (screen !== 'COMBAT') return;
    clearHeldInputs();
    engineRef.current.togglePause();
    setHud(engineRef.current.getHudSnapshot());
  }, [screen, clearHeldInputs]);

  const handleTriggerAbility = useCallback((slot: AbilitySlot) => {
    if (engineRef.current.phase !== 'FIGHTING') return;
    if (slot === 'normal') queuedRef.current.normalAttack = true;
    else if (slot === 'ability1') queuedRef.current.ability1 = true;
    else if (slot === 'ability2') queuedRef.current.ability2 = true;
    else if (slot === 'ability3') queuedRef.current.ability3 = true;
    else if (slot === 'special') queuedRef.current.special = true;
  }, []);

  const handleSkipReplay = useCallback(() => {
    if (engineRef.current.phase !== 'KO_REPLAY') return;
    engineRef.current.skipKoReplay();
    setHud(engineRef.current.getHudSnapshot());
  }, []);

  // Keyboard Listeners (WASD, Arrows, F, Q, 1/2/3/4, Shift/Space, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;

      if (screen === 'COMBAT' && engineRef.current.phase === 'KO_REPLAY') {
        if (code === 'Space' || code === 'Enter' || code === 'Escape') {
          e.preventDefault();
          engineRef.current.skipKoReplay();
          setHud(engineRef.current.getHudSnapshot());
        }
        return;
      }

      if (code === 'Escape' || (code === 'KeyP' && !e.repeat && screen === 'COMBAT')) {
        if (showSettingsOverlay) {
          setShowSettingsOverlay(false);
          return;
        }
        if (screen === 'COMBAT') {
          clearHeldInputs();
          engineRef.current.togglePause();
          setHud(engineRef.current.getHudSnapshot());
        } else if (screen === 'HOW_TO_PLAY' || screen === 'SETTINGS') {
          setScreen('MAIN_MENU');
        }
        return;
      }

      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      if (!e.repeat && screen === 'COMBAT' && engineRef.current.phase === 'FIGHTING') {
        if (code === 'KeyQ') queuedRef.current.normalAttack = true;
        if (code === 'Digit1' || code === 'Numpad1') queuedRef.current.ability1 = true;
        if (code === 'Digit2' || code === 'Numpad2') queuedRef.current.ability2 = true;
        if (code === 'Digit3' || code === 'Numpad3') queuedRef.current.ability3 = true;
        if (code === 'Digit4' || code === 'Numpad4') queuedRef.current.special = true;
        if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space') {
          queuedRef.current.dodge = true;
        }
        if (engineRef.current.mode === 'practice') {
          if (code === 'KeyR') {
            engineRef.current.resetPracticeDummy();
            setHud(engineRef.current.getHudSnapshot());
          } else if (code === 'KeyC') {
            engineRef.current.resetPracticeCooldowns();
            setHud(engineRef.current.getHudSnapshot());
          }
        }
      }

      keysRef.current.add(code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [screen, showSettingsOverlay, clearHeldInputs]);

  // Main 60fps 2D Canvas Game & Background Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudTick = 0;

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(320, Math.floor(rect.width));
        const h = Math.max(240, Math.floor(rect.height));

        if (
          canvas.width !== Math.floor(w * dpr) ||
          canvas.height !== Math.floor(h * dpr)
        ) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        const keys = keysRef.current;
        const p1Input: FighterInput = {
          left: keys.has('KeyA') || keys.has('ArrowLeft'),
          right: keys.has('KeyD') || keys.has('ArrowRight'),
          jump: keys.has('KeyW') || keys.has('ArrowUp'),
          crouch: keys.has('KeyS'),
          block: keys.has('KeyF') || keys.has('ArrowDown'),
          normalAttack: queuedRef.current.normalAttack,
          ability1: queuedRef.current.ability1,
          ability2: queuedRef.current.ability2,
          ability3: queuedRef.current.ability3,
          special: queuedRef.current.special,
          dodge: queuedRef.current.dodge,
        };

        queuedRef.current.normalAttack = false;
        queuedRef.current.ability1 = false;
        queuedRef.current.ability2 = false;
        queuedRef.current.ability3 = false;
        queuedRef.current.special = false;
        queuedRef.current.dodge = false;

        engineRef.current.step(dt, p1Input);

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          engineRef.current.render(
            ctx,
            w,
            h,
            arenaImgRef.current,
            arenaLoadedRef.current
          );
        }

        hudTick += dt;
        if (hudTick >= 1 / 30) {
          hudTick = 0;
          setHud(engineRef.current.getHudSnapshot());
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleCanvasMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (screen !== 'COMBAT') return;
      if (engineRef.current.phase === 'KO_REPLAY') {
        engineRef.current.skipKoReplay();
        setHud(engineRef.current.getHudSnapshot());
        return;
      }
      if (engineRef.current.phase !== 'FIGHTING') return;
      if (e.button === 0) {
        audioEngine.startMusic();
        queuedRef.current.normalAttack = true;
      }
    },
    [screen]
  );

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#090D16] select-none">
      {/* Live 2D Side-View Fighting Arena Canvas */}
      <canvas
        ref={canvasRef}
        onMouseDown={handleCanvasMouseDown}
        onContextMenu={(e) => e.preventDefault()}
        className={`block w-full h-full ${
          screen === 'COMBAT' ? 'cursor-crosshair' : 'cursor-default'
        }`}
      />

      {screen === 'MAIN_MENU' && (
        <MainMenu
          onPlay={() => {
            audioEngine.startMusic();
            setMode('versus');
            setScreen('SETUP');
          }}
          onPractice={() => {
            audioEngine.startMusic();
            setMode('practice');
            setScreen('SETUP');
          }}
          onHowToPlay={() => setScreen('HOW_TO_PLAY')}
          onSettings={() => setScreen('SETTINGS')}
        />
      )}

      {screen === 'HOW_TO_PLAY' && (
        <HowToPlayModal onClose={() => setScreen('MAIN_MENU')} />
      )}

      {screen === 'SETTINGS' && (
        <SettingsModal
          settings={audioSettings}
          onUpdate={updateSettings}
          onClose={() => setScreen('MAIN_MENU')}
        />
      )}

      {screen === 'SETUP' && (
        <SetupScreen
          mode={mode}
          p1Class={p1Class}
          p2Class={p2Class}
          difficulty={difficulty}
          dummyBehavior={dummyBehavior}
          onSelectMode={setMode}
          onSelectP1={handleSelectP1}
          onSelectP2={setP2Class}
          onSelectDifficulty={setDifficulty}
          onSelectDummyBehavior={setDummyBehavior}
          onBack={() => setScreen('MAIN_MENU')}
          onStartFight={handleStartFight}
        />
      )}

      {screen === 'COMBAT' && (
        <>
          <CombatHud
            hud={hud}
            difficulty={difficulty}
            muted={audioSettings.muted}
            onToggleMute={() => updateSettings({ muted: !audioSettings.muted })}
            onPause={handleTogglePause}
            onLeave={handleReturnMainMenu}
            onTriggerAbility={handleTriggerAbility}
            onSkipReplay={handleSkipReplay}
            onSetDummyBehavior={handleChangeDummyBehavior}
            onToggleInstantCooldowns={handleToggleInstantCooldowns}
            onResetCooldowns={handleResetPracticeCooldowns}
            onResetDummy={handleResetPracticeDummy}
          />

          {(hud.phase === 'PAUSED' || hud.phase === 'FINISHED') && (
            <CombatModal
              hud={hud}
              difficulty={difficulty}
              onResume={handleTogglePause}
              onRematch={handleStartFight}
              onChangeSetup={handleReturnSetup}
              onOpenSettings={() => setShowSettingsOverlay(true)}
              onMainMenu={handleReturnMainMenu}
            />
          )}

          {showSettingsOverlay && (
            <SettingsModal
              settings={audioSettings}
              onUpdate={updateSettings}
              onClose={() => setShowSettingsOverlay(false)}
            />
          )}
        </>
      )}
    </main>
  );
}
