import { useCallback, useEffect, useRef, useState } from 'react';
import { CombatHud } from './components/CombatHud';
import { CombatModal } from './components/CombatModal';
import { HowToPlayModal } from './components/HowToPlayModal';
import { LocalSearchOverlay } from './components/LocalSearchOverlay';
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
  MultiplayerStateFrame,
  ScreenView,
} from './game/types';

const SETTINGS_STORAGE_KEY = 'iron_ring_audio_settings_v1';
const LOCAL_NAME_STORAGE_KEY = 'iron_ring_local_player_name_v1';

interface HeldState {
  left: boolean;
  right: boolean;
  jump: boolean;
  crouch: boolean;
  block: boolean;
}

const EMPTY_HELD: HeldState = {
  left: false,
  right: false,
  jump: false,
  crouch: false,
  block: false,
};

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

  const [localPlayerName, setLocalPlayerName] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_NAME_STORAGE_KEY);
      if (saved && saved.trim().length > 0) return saved.slice(0, 16);
    } catch {
      // Ignore storage errors
    }
    return 'Fighter';
  });
  const [localLobbyStatus, setLocalLobbyStatus] = useState({
    searchingCount: 0,
    onlineCount: 0,
    connected: false,
  });
  const [localMatchPhase, setLocalMatchPhase] = useState<'IDLE' | 'SEARCHING' | 'IN_MATCH'>('IDLE');
  const [localSlot, setLocalSlot] = useState<'p1' | 'p2'>('p1');
  const [localNames, setLocalNames] = useState<{ p1: string; p2: string }>({
    p1: 'Player 1',
    p2: 'Player 2',
  });
  const [localMenuOpen, setLocalMenuOpen] = useState(false);
  const [rematchState, setRematchState] = useState<'idle' | 'waiting' | 'opponent_ready'>('idle');
  const [opponentLeftReason, setOpponentLeftReason] = useState<string | null>(null);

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

  // Live refs for animation frame & transport handlers
  const wsRef = useRef<WebSocket | null>(null);
  const httpClientIdRef = useRef<string | null>(null);
  const usingHttpFallbackRef = useRef(false);
  const pendingSearchRef = useRef<{ fighterClass: FighterClass; playerName: string } | null>(null);
  const p1ClassRef = useRef(p1Class);
  p1ClassRef.current = p1Class;
  const localPlayerNameRef = useRef(localPlayerName);
  localPlayerNameRef.current = localPlayerName;
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const localMatchPhaseRef = useRef(localMatchPhase);
  localMatchPhaseRef.current = localMatchPhase;
  const localMenuOpenRef = useRef(localMenuOpen);
  localMenuOpenRef.current = localMenuOpen;
  const rematchStateRef = useRef(rematchState);
  rematchStateRef.current = rematchState;
  const lastSentHeldRef = useRef<HeldState>({ ...EMPTY_HELD });
  const lastInputSentAtRef = useRef<number>(0);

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

  const handleServerMessage = useCallback(
    (msg: Record<string, unknown>) => {
      const type = msg.type;
      if (type === 'connected' || type === 'lobby_status') {
        setLocalLobbyStatus({
          searchingCount: Number(msg.searchingCount) || 0,
          onlineCount: Number(msg.onlineCount) || 0,
          connected: true,
        });
      } else if (type === 'searching') {
        localMatchPhaseRef.current = 'SEARCHING';
        setLocalMatchPhase('SEARCHING');
        setLocalLobbyStatus((prev) => ({
          ...prev,
          searchingCount: Number(msg.searchingCount) || prev.searchingCount,
          connected: true,
        }));
      } else if (type === 'search_cancelled') {
        localMatchPhaseRef.current = 'IDLE';
        setLocalMatchPhase('IDLE');
      } else if (type === 'match_found' || type === 'rematch_started') {
        const p1Cls = msg.p1Class as FighterClass;
        const p2Cls = msg.p2Class as FighterClass;
        const slot = (msg.slot === 'p2' ? 'p2' : 'p1') as 'p1' | 'p2';
        const p1Name = typeof msg.p1Name === 'string' ? msg.p1Name : 'Player 1';
        const p2Name = typeof msg.p2Name === 'string' ? msg.p2Name : 'Player 2';

        pendingSearchRef.current = null;
        clearHeldInputs();
        lastSentHeldRef.current = { ...EMPTY_HELD };

        // Update refs immediately so background tabs never drop incoming state frames
        modeRef.current = 'local';
        localMatchPhaseRef.current = 'IN_MATCH';
        localMenuOpenRef.current = false;
        rematchStateRef.current = 'idle';
        screenRef.current = 'COMBAT';

        setMode('local');
        setLocalSlot(slot);
        setLocalNames({ p1: p1Name, p2: p2Name });
        setLocalMatchPhase('IN_MATCH');
        setLocalMenuOpen(false);
        setRematchState('idle');
        setOpponentLeftReason(null);
        setShowSettingsOverlay(false);

        audioEngine.startMusic();
        engineRef.current.startLocalMatch(p1Cls, p2Cls, slot);
        setScreen('COMBAT');
        setHud(engineRef.current.getHudSnapshot());
      } else if (type === 'state') {
        if (localMatchPhaseRef.current !== 'IN_MATCH') return;
        const frame = msg.frame as MultiplayerStateFrame | undefined;
        if (!frame) return;
        engineRef.current.applyMultiplayerState(frame);
        setHud(engineRef.current.getHudSnapshot());
      } else if (type === 'opponent_rematch') {
        if (rematchStateRef.current === 'idle') {
          rematchStateRef.current = 'opponent_ready';
          setRematchState('opponent_ready');
        }
      } else if (type === 'opponent_left') {
        clearHeldInputs();
        localMatchPhaseRef.current = 'IDLE';
        localMenuOpenRef.current = false;
        setLocalMatchPhase('IDLE');
        setLocalMenuOpen(false);
        setOpponentLeftReason(
          typeof msg.reason === 'string' && msg.reason.length > 0
            ? msg.reason
            : 'Your opponent left the local match.'
        );
      }
    },
    [clearHeldInputs]
  );

  const sendWs = useCallback(
    (payload: Record<string, unknown>): boolean => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify(payload));
          return true;
        } catch {
          // Fall through to HTTP fallback if active
        }
      }

      if (usingHttpFallbackRef.current) {
        const type = payload.type;
        if (type === 'search') {
          void fetch('/api/local/search', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clientId: httpClientIdRef.current ?? '',
              fighterClass: payload.fighterClass,
              playerName: payload.playerName,
            }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              if (!data) return;
              if (typeof data.clientId === 'string') {
                httpClientIdRef.current = data.clientId;
              }
              if (Array.isArray(data.events)) {
                for (const ev of data.events) {
                  if (ev && typeof ev === 'object') {
                    handleServerMessage(ev as Record<string, unknown>);
                  }
                }
              }
            })
            .catch(() => {});
          return true;
        }
        const clientId = httpClientIdRef.current;
        if (!clientId) return false;
        if (type === 'cancel_search') {
          void fetch('/api/local/cancel', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clientId }),
          }).catch(() => {});
          return true;
        }
        if (type === 'input') {
          void fetch('/api/local/input', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clientId,
              held: payload.held,
              edges: payload.edges,
            }),
          }).catch(() => {});
          return true;
        }
        if (type === 'skip_replay' || type === 'rematch' || type === 'leave_match') {
          void fetch('/api/local/action', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clientId, action: type }),
          }).catch(() => {});
          return true;
        }
      }

      return false;
    },
    [handleServerMessage]
  );

  const handleChangeLocalPlayerName = useCallback((name: string) => {
    const clipped = name.slice(0, 16);
    setLocalPlayerName(clipped);
    try {
      localStorage.setItem(LOCAL_NAME_STORAGE_KEY, clipped);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Persistent WebSocket connection with ping keepalive & HTTP polling fallback
  useEffect(() => {
    let unmounted = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let fallbackActivateTimer: ReturnType<typeof setTimeout> | null = null;
    let httpPollTimer: ReturnType<typeof setTimeout> | null = null;
    let httpPollInFlight = false;

    const stopHttpFallback = () => {
      usingHttpFallbackRef.current = false;
      if (httpPollTimer) {
        clearTimeout(httpPollTimer);
        httpPollTimer = null;
      }
      if (httpClientIdRef.current) {
        const id = httpClientIdRef.current;
        httpClientIdRef.current = null;
        void fetch('/api/local/action', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clientId: id, action: 'disconnect' }),
        }).catch(() => {});
      }
    };

    const scheduleHttpPoll = (delayMs: number) => {
      if (unmounted || !usingHttpFallbackRef.current) return;
      if (httpPollTimer) clearTimeout(httpPollTimer);
      httpPollTimer = setTimeout(() => void runHttpPoll(), delayMs);
    };

    const runHttpPoll = async () => {
      if (unmounted || !usingHttpFallbackRef.current || httpPollInFlight) return;
      httpPollInFlight = true;
      try {
        if (!httpClientIdRef.current) {
          const res = await fetch('/api/local/session', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          });
          if (res.ok) {
            const data = await res.json();
            httpClientIdRef.current = data.clientId;
            setLocalLobbyStatus({
              searchingCount: Number(data.searchingCount) || 0,
              onlineCount: Number(data.onlineCount) || 0,
              connected: true,
            });
            if (pendingSearchRef.current || localMatchPhaseRef.current === 'SEARCHING') {
              const req = pendingSearchRef.current ?? {
                fighterClass: p1ClassRef.current,
                playerName: localPlayerNameRef.current,
              };
              pendingSearchRef.current = null;
              sendWs({
                type: 'search',
                fighterClass: req.fighterClass,
                playerName: req.playerName,
              });
            }
          }
        } else {
          const res = await fetch(
            `/api/local/poll?clientId=${encodeURIComponent(httpClientIdRef.current)}`,
            { credentials: 'include' }
          );
          if (res.status === 404) {
            httpClientIdRef.current = null;
          } else if (res.ok) {
            const data = await res.json();
            setLocalLobbyStatus({
              searchingCount: Number(data.searchingCount) || 0,
              onlineCount: Number(data.onlineCount) || 0,
              connected: true,
            });
            if (Array.isArray(data.events)) {
              for (const ev of data.events) {
                if (ev && typeof ev === 'object') {
                  handleServerMessage(ev as Record<string, unknown>);
                }
              }
            }
            if (data.frame) {
              handleServerMessage({ type: 'state', frame: data.frame });
            }
          }
        }
      } catch {
        // Retry on next poll
      } finally {
        httpPollInFlight = false;
        const nextDelay = localMatchPhaseRef.current === 'IN_MATCH' ? 33 : 280;
        scheduleHttpPoll(nextDelay);
      }
    };

    const startHttpFallback = () => {
      if (unmounted || usingHttpFallbackRef.current) return;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
      usingHttpFallbackRef.current = true;
      void runHttpPoll();
    };

    const connectWs = () => {
      if (unmounted) return;
      if (usingHttpFallbackRef.current && localMatchPhaseRef.current === 'IN_MATCH') {
        reconnectTimer = setTimeout(connectWs, 3000);
        return;
      }
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/local`);
      wsRef.current = ws;

      if (fallbackActivateTimer) clearTimeout(fallbackActivateTimer);
      fallbackActivateTimer = setTimeout(() => {
        if (!unmounted && ws.readyState !== WebSocket.OPEN) {
          startHttpFallback();
        }
      }, 1200);

      ws.onopen = () => {
        if (unmounted) {
          ws.close();
          return;
        }
        if (usingHttpFallbackRef.current && localMatchPhaseRef.current === 'IN_MATCH') {
          ws.close();
          return;
        }
        if (fallbackActivateTimer) {
          clearTimeout(fallbackActivateTimer);
          fallbackActivateTimer = null;
        }
        stopHttpFallback();
        setLocalLobbyStatus((prev) => ({ ...prev, connected: true }));

        if (pingTimer) clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // Ignore ping errors
            }
          }
        }, 15_000);

        // Re-queue automatically if the user was searching when WS connected/reconnected
        if (pendingSearchRef.current || localMatchPhaseRef.current === 'SEARCHING') {
          const req = pendingSearchRef.current ?? {
            fighterClass: p1ClassRef.current,
            playerName: localPlayerNameRef.current,
          };
          pendingSearchRef.current = null;
          ws.send(
            JSON.stringify({
              type: 'search',
              fighterClass: req.fighterClass,
              playerName: req.playerName,
            })
          );
        }
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          const parsed = JSON.parse(String(event.data));
          if (!parsed || typeof parsed !== 'object') return;
          msg = parsed as Record<string, unknown>;
        } catch {
          return;
        }
        handleServerMessage(msg);
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!usingHttpFallbackRef.current && localMatchPhaseRef.current === 'IN_MATCH') {
          clearHeldInputs();
          localMatchPhaseRef.current = 'IDLE';
          localMenuOpenRef.current = false;
          setLocalMatchPhase('IDLE');
          setLocalMenuOpen(false);
          setOpponentLeftReason('Connection to the local match server was lost.');
        }
        if (!unmounted) {
          startHttpFallback();
          reconnectTimer = setTimeout(connectWs, 3000);
        }
      };
    };

    connectWs();
    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (fallbackActivateTimer) clearTimeout(fallbackActivateTimer);
      stopHttpFallback();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [clearHeldInputs, handleServerMessage, sendWs]);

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
            : cls === 'sky_assassin'
            ? 'momentumist'
            : 'boxer'
        );
      }
    },
    [p2Class]
  );

  const beginLocalSearch = useCallback(
    (fighterClass: FighterClass, playerName: string) => {
      clearHeldInputs();
      setOpponentLeftReason(null);
      setRematchState('idle');
      setLocalMenuOpen(false);
      localMatchPhaseRef.current = 'SEARCHING';
      setLocalMatchPhase('SEARCHING');

      const sent = sendWs({
        type: 'search',
        fighterClass,
        playerName,
      });
      if (!sent) {
        pendingSearchRef.current = { fighterClass, playerName };
      } else {
        pendingSearchRef.current = null;
      }
    },
    [clearHeldInputs, sendWs]
  );

  const handleCancelLocalSearch = useCallback(() => {
    pendingSearchRef.current = null;
    sendWs({ type: 'cancel_search' });
    localMatchPhaseRef.current = 'IDLE';
    setLocalMatchPhase('IDLE');
  }, [sendWs]);

  const handleStartFight = useCallback(() => {
    clearHeldInputs();
    audioEngine.startMusic();
    if (mode === 'local') {
      beginLocalSearch(p1Class, localPlayerName);
      return;
    }
    if (mode === 'practice') {
      engineRef.current.startPractice(p1Class, p2Class, dummyBehavior);
    } else {
      engineRef.current.startMatch(p1Class, p2Class, difficulty, mode);
    }
    setScreen('COMBAT');
    setShowSettingsOverlay(false);
    setHud(engineRef.current.getHudSnapshot());
  }, [mode, p1Class, p2Class, difficulty, dummyBehavior, localPlayerName, beginLocalSearch, clearHeldInputs]);

  const leaveActiveLocalState = useCallback(() => {
    pendingSearchRef.current = null;
    if (localMatchPhaseRef.current === 'IN_MATCH') {
      sendWs({ type: 'leave_match' });
    } else if (localMatchPhaseRef.current === 'SEARCHING') {
      sendWs({ type: 'cancel_search' });
    }
    localMatchPhaseRef.current = 'IDLE';
    localMenuOpenRef.current = false;
    rematchStateRef.current = 'idle';
    setLocalMatchPhase('IDLE');
    setLocalMenuOpen(false);
    setRematchState('idle');
    setOpponentLeftReason(null);
  }, [sendWs]);

  const handleReturnMainMenu = useCallback(() => {
    clearHeldInputs();
    leaveActiveLocalState();
    engineRef.current.startDemoMode();
    setShowSettingsOverlay(false);
    setScreen('MAIN_MENU');
    setHud(engineRef.current.getHudSnapshot());
  }, [clearHeldInputs, leaveActiveLocalState]);

  const handleReturnSetup = useCallback(() => {
    clearHeldInputs();
    leaveActiveLocalState();
    engineRef.current.startDemoMode();
    setShowSettingsOverlay(false);
    setScreen('SETUP');
    setHud(engineRef.current.getHudSnapshot());
  }, [clearHeldInputs, leaveActiveLocalState]);

  const handleFindNewLocal = useCallback(() => {
    clearHeldInputs();
    if (localMatchPhaseRef.current === 'IN_MATCH') {
      sendWs({ type: 'leave_match' });
    }
    engineRef.current.startDemoMode();
    setMode('local');
    setShowSettingsOverlay(false);
    setScreen('SETUP');
    setHud(engineRef.current.getHudSnapshot());
    beginLocalSearch(p1Class, localPlayerName);
  }, [clearHeldInputs, sendWs, beginLocalSearch, p1Class, localPlayerName]);

  const handleRematch = useCallback(() => {
    if (mode === 'local') {
      if (rematchState === 'waiting') return;
      rematchStateRef.current = 'waiting';
      setRematchState('waiting');
      sendWs({ type: 'rematch' });
      return;
    }
    handleStartFight();
  }, [mode, rematchState, sendWs, handleStartFight]);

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
    if (mode === 'local') {
      setLocalMenuOpen((prev) => !prev);
      return;
    }
    engineRef.current.togglePause();
    setHud(engineRef.current.getHudSnapshot());
  }, [screen, mode, clearHeldInputs]);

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
    if (mode === 'local') {
      sendWs({ type: 'skip_replay' });
      return;
    }
    engineRef.current.skipKoReplay();
    setHud(engineRef.current.getHudSnapshot());
  }, [mode, sendWs]);

  // Keyboard Listeners (WASD, Arrows, F, Q, 1/2/3/4, Shift/Space, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      const code = e.code;

      if (screen === 'COMBAT' && engineRef.current.phase === 'KO_REPLAY') {
        if (code === 'Space' || code === 'Enter' || code === 'Escape') {
          e.preventDefault();
          if (modeRef.current === 'local') {
            sendWs({ type: 'skip_replay' });
          } else {
            engineRef.current.skipKoReplay();
            setHud(engineRef.current.getHudSnapshot());
          }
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
          if (modeRef.current === 'local') {
            setLocalMenuOpen((prev) => !prev);
          } else {
            engineRef.current.togglePause();
            setHud(engineRef.current.getHudSnapshot());
          }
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
  }, [screen, showSettingsOverlay, clearHeldInputs, sendWs]);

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
        const isLiveLocalMatch =
          screenRef.current === 'COMBAT' &&
          modeRef.current === 'local' &&
          localMatchPhaseRef.current === 'IN_MATCH';

        if (isLiveLocalMatch) {
          const canControl =
            engineRef.current.phase === 'FIGHTING' && !localMenuOpenRef.current;
          const held: HeldState = canControl
            ? {
                left: keys.has('KeyA') || keys.has('ArrowLeft'),
                right: keys.has('KeyD') || keys.has('ArrowRight'),
                jump: keys.has('KeyW') || keys.has('ArrowUp'),
                crouch: keys.has('KeyS'),
                block: keys.has('KeyF') || keys.has('ArrowDown'),
              }
            : { ...EMPTY_HELD };

          const edges = canControl
            ? { ...queuedRef.current }
            : {
                normalAttack: false,
                ability1: false,
                ability2: false,
                ability3: false,
                special: false,
                dodge: false,
              };

          queuedRef.current.normalAttack = false;
          queuedRef.current.ability1 = false;
          queuedRef.current.ability2 = false;
          queuedRef.current.ability3 = false;
          queuedRef.current.special = false;
          queuedRef.current.dodge = false;

          const prev = lastSentHeldRef.current;
          const heldChanged =
            held.left !== prev.left ||
            held.right !== prev.right ||
            held.jump !== prev.jump ||
            held.crouch !== prev.crouch ||
            held.block !== prev.block;
          const hasEdges =
            edges.normalAttack ||
            edges.ability1 ||
            edges.ability2 ||
            edges.ability3 ||
            edges.special ||
            edges.dodge;

          if (heldChanged || hasEdges || now - lastInputSentAtRef.current >= 100) {
            lastSentHeldRef.current = held;
            lastInputSentAtRef.current = now;
            sendWs({ type: 'input', held, edges });
          }
        } else {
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

          hudTick += dt;
          if (hudTick >= 1 / 30) {
            hudTick = 0;
            setHud(engineRef.current.getHudSnapshot());
          }
        }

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
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [sendWs]);

  const handleCanvasMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (screen !== 'COMBAT') return;
      if (engineRef.current.phase === 'KO_REPLAY') {
        if (mode === 'local') {
          sendWs({ type: 'skip_replay' });
        } else {
          engineRef.current.skipKoReplay();
          setHud(engineRef.current.getHudSnapshot());
        }
        return;
      }
      if (engineRef.current.phase !== 'FIGHTING') return;
      if (e.button === 0) {
        audioEngine.startMusic();
        queuedRef.current.normalAttack = true;
      }
    },
    [screen, mode, sendWs]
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
          onLocal={() => {
            audioEngine.startMusic();
            setMode('local');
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
          localPlayerName={localPlayerName}
          localSearchingCount={localLobbyStatus.searchingCount}
          localOnlineCount={localLobbyStatus.onlineCount}
          onSelectMode={setMode}
          onSelectP1={handleSelectP1}
          onSelectP2={setP2Class}
          onSelectDifficulty={setDifficulty}
          onSelectDummyBehavior={setDummyBehavior}
          onChangeLocalPlayerName={handleChangeLocalPlayerName}
          onBack={handleReturnMainMenu}
          onStartFight={handleStartFight}
        />
      )}

      {localMatchPhase === 'SEARCHING' && (
        <LocalSearchOverlay
          playerClass={p1Class}
          playerName={localPlayerName}
          searchingCount={localLobbyStatus.searchingCount}
          onlineCount={localLobbyStatus.onlineCount}
          connected={localLobbyStatus.connected}
          onCancel={handleCancelLocalSearch}
        />
      )}

      {screen === 'COMBAT' && (
        <>
          <CombatHud
            hud={hud}
            difficulty={difficulty}
            localSlot={localSlot}
            localNames={localNames}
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

          {(hud.phase === 'PAUSED' ||
            hud.phase === 'FINISHED' ||
            (mode === 'local' && (localMenuOpen || Boolean(opponentLeftReason)))) && (
            <CombatModal
              hud={hud}
              difficulty={difficulty}
              localSlot={localSlot}
              localNames={localNames}
              localMenuOpen={localMenuOpen}
              rematchState={rematchState}
              opponentLeftReason={opponentLeftReason}
              onResume={handleTogglePause}
              onRematch={handleRematch}
              onFindNewLocal={handleFindNewLocal}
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
