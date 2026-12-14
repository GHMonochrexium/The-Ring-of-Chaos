import { audioEngine } from './audio.ts';
import { getActiveLimbWorldPos, renderFighter2D } from './fighterRenderer.ts';
import {
  ARENA_LEFT_BOUND,
  ARENA_RIGHT_BOUND,
  CLASS_DEFINITIONS,
  FFA_MATCH_DURATION_SECONDS,
  GRAVITY,
  MATCH_DURATION_SECONDS,
  MAX_HP,
  MAX_SHIELD,
  SHIELD_DECAY_PER_SEC,
  SHIELD_REPAIR_PER_SEC,
  STAGE_WIDTH,
} from './types.ts';
import type {
  AbilitySlot,
  Camera2D,
  CombatCallout,
  Difficulty,
  DummyBehavior,
  FighterClass,
  FighterInput,
  FighterState,
  GameMode,
  HudSnapshot,
  ImpactFlash,
  MatchPhase,
  MultiplayerStateFrame,
  ReplayFighterFrame,
  ReplayFrame,
  SfxEventItem,
  ShockwaveRing,
  SlashEffect,
  VfxParticle,
} from './types.ts';
import {
  FLOOR_VIRTUAL_Y,
  VIRTUAL_HEIGHT,
  renderArenaBackground,
  renderArenaVfx,
  renderCinematicReplayOverlay,
} from './vfxRenderer.ts';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function getFighterMaxHp(thisClass: FighterClass, otherClassesInMatch: FighterClass | FighterClass[]): number {
  const others = Array.isArray(otherClassesInMatch) ? otherClassesInMatch : [otherClassesInMatch];
  const hasSkyAssassin = thisClass === 'sky_assassin' || others.includes('sky_assassin');
  if (!hasSkyAssassin) return 250;
  return thisClass === 'sky_assassin' ? 100 : 1000;
}


function getRandomDemoPair(): [FighterClass, FighterClass] {
  const classes: FighterClass[] = ['boxer', 'karate', 'wrestler', 'bone_breaker', 'sky_assassin', 'momentumist'];
  const i1 = Math.floor(Math.random() * classes.length);
  const c1 = classes[i1];
  classes.splice(i1, 1);
  const c2 = classes[Math.floor(Math.random() * classes.length)];
  return [c1, c2];
}

function createFighter(
  slot: 'p1' | 'p2' | 'p3' | 'p4',
  fighterClass: FighterClass,
  isAltPalette: boolean,
  customHp?: number
): FighterState {
  const def = CLASS_DEFINITIONS[fighterClass];
  const maxHp = customHp !== undefined ? customHp : (fighterClass === 'sky_assassin' ? 100 : 250);
  return {
    slot,
    fighterClass,
    isAltPalette,
    teamId: 0,
    x: slot === 'p1' ? 520 : 920,
    y: 0,
    vx: 0,
    vy: 0,
    facing: slot === 'p1' ? 1 : -1,
    hp: maxHp,
    trailHp: maxHp,
    maxHp: maxHp,
    shieldHp: MAX_SHIELD,
    maxShield: MAX_SHIELD,
    shieldBroken: false,
    shieldPermanentlyBroken: false,
    animState: 'IDLE',
    stateTime: 0,
    stateDuration: 0,
    subStep: 0,
    hitsDeliveredInMove: 0,
    cooldowns: {
      normal: 0,
      ability1: 0,
      ability2: 0,
      ability3: 0,
      special: 10,
    },
    maxCooldowns: {
      normal: def.abilities[0].cooldown,
      ability1: def.abilities[1].cooldown,
      ability2: def.abilities[2].cooldown,
      ability3: def.abilities[3].cooldown,
      special: def.abilities[4].cooldown,
    },
    stunTimer: 0,
    stunFromQuickPunch: false,
    quickPunchCount: 0,
    flooredTimer: 0,
    enragedTimer: 0,
    chargeTimer: 0,
    treadmillSpeedTimer: 0,
    momentumSpeed: 0,
    momentumDashResets: 0,
    flow: fighterClass === 'bone_breaker' ? 50 : 0,
    blackAuraTimer: 0,
    brokenHandAbilities: [],
    brokenSkull: false,
    skyDiveStartY: 0,
    daggerBleedRemaining: 0,
    daggerBleedTimer: 0,
    daggerAttackerSlot: null,
    invulnTimer: 0,
    counterTimingWindow: 0,
    hitFlashTimer: 0,
    pendingCounterTargetX: null,
    knockoutCinematic: {
      active: false,
      role: 'victim',
      phase: 'HOOK_LAUNCH',
      timer: 0,
      originX: 0,
      outX: 0,
      returnX: 0,
      spinAngle: 0,
    },
    grappleCinematic: {
      active: false,
      kind: 'SKYDIVE',
      role: 'victim',
      phase: '',
      timer: 0,
      phaseDuration: 0,
      originX: 0,
      targetX: 0,
      dir: 1,
      spinAngle: 0,
      subHits: 0,
    },
    afterimages: [],
    limbTrail: [],
    stats: {
      damageDealt: 0,
      abilitiesLanded: 0,
      countersSucceeded: 0,
      attacksBlocked: 0,
    },
  };
}

export class CombatEngine {
  public p1: FighterState;
  public p2: FighterState;
  public p3?: FighterState;
  public p4?: FighterState;
  public fighters: FighterState[] = [];
  public phase: MatchPhase = 'FIGHTING';
  public mode: GameMode = 'versus';
  public difficulty: Difficulty = 'normal';
  public dummyBehavior: DummyBehavior = 'idle';
  public instantCooldowns = false;
  public timerSeconds = MATCH_DURATION_SECONDS;
  public bannerText: string | null = null;
  public bannerSubtext: string | null = null;
  public winner: 'p1' | 'p2' | 'draw' | null = null;
  public demoMode = true;
  public localYouSlot: 'p1' | 'p2' = 'p1';

  private introTimer = 0;
  private pausedFromPhase: 'INTRO' | 'FIGHTING' = 'FIGHTING';
  private globalTime = 0;
  private hitstopTimer = 0;
  private afterimageTick = 0;
  private screenShakeEnabled = true;
  private syncedReplayProgress = 0;

  private eventToast: { text: string; color: string; id: number } | null = null;
  private toastCounter = 0;
  private toastTimer = 0;
  private specialReadyAnnounced = { p1: false, p2: false };

  // Practice Training Dummy telemetry & timers
  private practiceComboHits = 0;
  private practiceComboDamage = 0;
  private practiceLastHit = 0;
  private practiceBestComboHits = 0;
  private practiceBestComboDamage = 0;
  private practiceTotalDamage = 0;
  private practiceComboResetTimer = 0;
  private practiceDummyHealTimer = 0;
  private practicePlayerHealTimer = 0;
  private practiceDummyShieldTimer = 0;
  private dummyAttackTimer = 0.9;
  private dummyAttackStep = 0;

  private particles: VfxParticle[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private slashes: SlashEffect[] = [];
  private flashes: ImpactFlash[] = [];
  private callouts: CombatCallout[] = [];

  private replayBuffer: ReplayFrame[] = [];
  private replayFrames: ReplayFrame[] = [];
  private replayFrameIndex = 0;
  private replayPlaybackTime = 0;
  private replayEndHold = 0;
  private replayImpactTriggered = false;
  private koPendingReplay = false;
  private koLeadoutTimer = 0;

  private aiTimers: Record<'p1' | 'p2' | 'p3' | 'p4', { react: number; intent: 'approach' | 'retreat' | 'block' | 'idle' }> = {
    p1: { react: 0.3, intent: 'idle' },
    p2: { react: 0.3, intent: 'idle' },
    p3: { react: 0.3, intent: 'idle' },
    p4: { react: 0.3, intent: 'idle' },
  };


  public camera: Camera2D = {
    x: STAGE_WIDTH / 2,
    y: 0,
    zoom: 1,
    shakeIntensity: 0,
    shakeX: 0,
    shakeY: 0,
    cinematicDim: 0,
  };

  constructor() {
    const [c1, c2] = getRandomDemoPair();
    const f1 = createFighter('p1', c1, false, getFighterMaxHp(c1, c2));
    const f2 = createFighter('p2', c2, c1 === c2, getFighterMaxHp(c2, c1));
    f1.teamId = 0; f1.x = 520;
    f2.teamId = 1; f2.x = 920;
    this.fighters = [f1, f2];
    this.p1 = f1;
    this.p2 = f2;
  }

  public setScreenShake(enabled: boolean): void {
    this.screenShakeEnabled = enabled;
  }

  public startDemoMode(): void {
    this.demoMode = true;
    this.mode = 'versus';
    const [c1, c2] = getRandomDemoPair();
    const f1 = createFighter('p1', c1, false, getFighterMaxHp(c1, c2));
    const f2 = createFighter('p2', c2, c1 === c2, getFighterMaxHp(c2, c1));
    f1.teamId = 0; f1.x = 520;
    f2.teamId = 1; f2.x = 920;
    this.fighters = [f1, f2];
    this.p1 = f1;
    this.p2 = f2;
    this.p3 = undefined;
    this.p4 = undefined;
    this.phase = 'FIGHTING';
    this.difficulty = 'normal';
    this.timerSeconds = MATCH_DURATION_SECONDS;
    this.bannerText = null;
    this.bannerSubtext = null;
    this.winner = null;
    this.replayBuffer = [];
    this.replayFrames = [];
    this.koPendingReplay = false;
    this.koLeadoutTimer = 0;
    this.clearVfx();
  }

  public startLocalMatch(
    p1Class: FighterClass,
    p2Class: FighterClass,
    youSlot: 'p1' | 'p2' = 'p1'
  ): void {
    this.localYouSlot = youSlot;
    this.syncedReplayProgress = 0;
    this.startMatch(p1Class, p2Class, 'normal', 'local');
  }

  public startMatch(
    p1Class: FighterClass,
    p2Class: FighterClass,
    difficulty: Difficulty,
    mode: GameMode = 'versus'
  ): void {
    this.demoMode = false;
    this.mode = mode;
    this.instantCooldowns = false;
    this.difficulty = difficulty;
    if (mode !== 'local') {
      this.localYouSlot = 'p1';
    }

    const allClasses: FighterClass[] = ['boxer', 'karate', 'wrestler', 'bone_breaker', 'sky_assassin', 'momentumist'];
    const getRandomOther = (exclude: FighterClass[]) => {
      const filtered = allClasses.filter(c => !exclude.includes(c));
      const pool = filtered.length > 0 ? filtered : allClasses;
      return pool[Math.floor(Math.random() * pool.length)];
    };

    if (mode === 'ffa') {
      const b1 = getRandomOther([p1Class]);
      const b2 = getRandomOther([p1Class, b1]);
      const b3 = getRandomOther([p1Class, b1, b2]);
      const matchClasses: FighterClass[] = [p1Class, b1, b2, b3];

      const f1 = createFighter('p1', p1Class, false, getFighterMaxHp(p1Class, matchClasses));
      const f2 = createFighter('p2', b1, b1 === p1Class, getFighterMaxHp(b1, matchClasses));
      const f3 = createFighter('p3', b2, b2 === p1Class || b2 === b1, getFighterMaxHp(b2, matchClasses));
      const f4 = createFighter('p4', b3, b3 === p1Class || b3 === b1 || b3 === b2, getFighterMaxHp(b3, matchClasses));

      f1.teamId = 0; f1.x = 360;
      f2.teamId = 1; f2.x = 600;
      f3.teamId = 2; f3.x = 840;
      f4.teamId = 3; f4.x = 1080;

      this.fighters = [f1, f2, f3, f4];
    } else {
      const p1MaxHp = getFighterMaxHp(p1Class, p2Class);
      const p2MaxHp = getFighterMaxHp(p2Class, p1Class);
      const f1 = createFighter('p1', p1Class, false, p1MaxHp);
      const f2 = createFighter('p2', p2Class, p1Class === p2Class, p2MaxHp);
      f1.teamId = 0; f1.x = 520;
      f2.teamId = 1; f2.x = 920;
      this.fighters = [f1, f2];
    }

    this.p1 = this.fighters[0];
    this.p2 = this.fighters[1];
    this.p3 = this.fighters[2];
    this.p4 = this.fighters[3];

    this.timerSeconds = mode === 'ffa' ? FFA_MATCH_DURATION_SECONDS : MATCH_DURATION_SECONDS;
    this.phase = 'INTRO';
    this.introTimer = 1.45;
    this.bannerText = 'READY';
    this.bannerSubtext = mode === 'ffa' ? '4-WAY FREE-FOR-ALL BRAWL' : `${CLASS_DEFINITIONS[p1Class].name.toUpperCase()} VS ${CLASS_DEFINITIONS[p2Class].name.toUpperCase()}`;
    this.winner = null;
    this.hitstopTimer = 0;
    this.specialReadyAnnounced = { p1: false, p2: false };
    this.eventToast = null;
    this.replayBuffer = [];
    this.replayFrames = [];
    this.replayFrameIndex = 0;
    this.replayPlaybackTime = 0;
    this.replayEndHold = 0;
    this.replayImpactTriggered = false;
    this.koPendingReplay = false;
    this.koLeadoutTimer = 0;
    this.clearVfx();

    this.camera.x = STAGE_WIDTH / 2;
    this.camera.y = 0;
    this.camera.zoom = 1;
    this.camera.shakeIntensity = 0;
    this.camera.cinematicDim = 0;

    audioEngine.playRingBell();
  }

  public startPractice(
    p1Class: FighterClass,
    p2Class: FighterClass,
    dummyBehavior: DummyBehavior
  ): void {
    this.demoMode = false;
    this.mode = 'practice';
    this.dummyBehavior = dummyBehavior;
    const p1MaxHp = getFighterMaxHp(p1Class, p2Class);
    const p2MaxHp = getFighterMaxHp(p2Class, p1Class);
    const f1 = createFighter('p1', p1Class, false, p1MaxHp);
    const f2 = createFighter('p2', p2Class, p1Class === p2Class, p2MaxHp);
    f1.teamId = 0; f1.x = 520;
    f2.teamId = 1; f2.x = 920;
    this.fighters = [f1, f2];
    this.p1 = f1;
    this.p2 = f2;
    this.p3 = undefined;
    this.p4 = undefined;
    this.p1.cooldowns.special = 0;
    this.p2.cooldowns.special = 0;
    this.timerSeconds = MATCH_DURATION_SECONDS;
    this.phase = 'FIGHTING';
    this.introTimer = 0;
    this.bannerText = null;
    this.bannerSubtext = null;
    this.winner = null;
    this.hitstopTimer = 0;
    this.specialReadyAnnounced = { p1: true, p2: true };
    this.eventToast = null;
    this.replayBuffer = [];
    this.replayFrames = [];
    this.koPendingReplay = false;
    this.koLeadoutTimer = 0;
    this.resetPracticeTelemetry();
    this.dummyAttackTimer = 0.85;
    this.dummyAttackStep = 0;
    this.clearVfx();

    this.camera.x = STAGE_WIDTH / 2;
    this.camera.y = 0;
    this.camera.zoom = 1;
    this.camera.shakeIntensity = 0;
    this.camera.cinematicDim = 0;

    const behaviorLabel =
      dummyBehavior === 'idle'
        ? 'IDLE DUMMY'
        : dummyBehavior === 'blocking'
        ? 'BLOCKING DUMMY'
        : 'ATTACKING DUMMY';
    this.pushToast(`PRACTICE MODE · ${behaviorLabel}`, '#38BDF8');
  }

  private resetPracticeTelemetry(): void {
    this.practiceComboHits = 0;
    this.practiceComboDamage = 0;
    this.practiceLastHit = 0;
    this.practiceBestComboHits = 0;
    this.practiceBestComboDamage = 0;
    this.practiceTotalDamage = 0;
    this.practiceComboResetTimer = 0;
    this.practiceDummyHealTimer = 0;
    this.practicePlayerHealTimer = 0;
    this.practiceDummyShieldTimer = 0;
  }

  public setDummyBehavior(behavior: DummyBehavior): void {
    if (this.mode !== 'practice') return;
    this.dummyBehavior = behavior;
    this.dummyAttackTimer = 0.7;
    this.dummyAttackStep = 0;
    if (behavior === 'blocking') {
      this.p2.shieldHp = MAX_SHIELD;
      this.p2.shieldBroken = false;
      this.p2.shieldPermanentlyBroken = false;
    }
    const label =
      behavior === 'idle'
        ? 'IDLE DUMMY'
        : behavior === 'blocking'
        ? 'BLOCKING DUMMY'
        : 'ATTACKING DUMMY';
    this.pushToast(`DUMMY MODE: ${label}`, '#38BDF8');
  }

  public setInstantCooldowns(enabled: boolean): void {
    this.instantCooldowns = enabled;
    if (enabled) {
      this.resetPracticeCooldowns(false);
      this.pushToast('INSTANT COOLDOWNS ON', '#F59E0B');
    } else {
      this.pushToast('NORMAL COOLDOWNS ON', '#94A3B8');
    }
  }

  public resetPracticeCooldowns(announce = true): void {
    this.p1.cooldowns.normal = 0;
    this.p1.cooldowns.ability1 = 0;
    this.p1.cooldowns.ability2 = 0;
    this.p1.cooldowns.ability3 = 0;
    this.p1.cooldowns.special = 0;
    this.p1.momentumDashResets = 0;
    this.p2.cooldowns.normal = 0;
    this.p2.cooldowns.ability1 = 0;
    this.p2.cooldowns.ability2 = 0;
    this.p2.cooldowns.ability3 = 0;
    this.p2.cooldowns.special = 0;
    this.p2.momentumDashResets = 0;
    if (announce) {
      this.pushToast('COOLDOWNS RESET', '#38BDF8');
    }
  }

  public resetPracticeDummy(): void {
    if (this.mode !== 'practice') return;
    const p1Cls = this.p1.fighterClass;
    const p2Cls = this.p2.fighterClass;
    this.p1 = createFighter('p1', p1Cls, false);
    this.p2 = createFighter('p2', p2Cls, p1Cls === p2Cls);
    this.p1.cooldowns.special = 0;
    this.p2.cooldowns.special = 0;
    this.hitstopTimer = 0;
    this.koPendingReplay = false;
    this.practiceComboHits = 0;
    this.practiceComboDamage = 0;
    this.practiceLastHit = 0;
    this.practiceTotalDamage = 0;
    this.practiceComboResetTimer = 0;
    this.practiceDummyHealTimer = 0;
    this.practicePlayerHealTimer = 0;
    this.practiceDummyShieldTimer = 0;
    this.dummyAttackTimer = 0.8;
    this.dummyAttackStep = 0;
    this.clearVfx();
    this.pushToast('DUMMY & ARENA RESET', '#38BDF8');
  }

  private clearVfx(): void {
    this.particles = [];
    this.shockwaves = [];
    this.slashes = [];
    this.flashes = [];
    this.callouts = [];
  }

  public togglePause(): void {
    if (this.demoMode) return;
    if (this.phase === 'FIGHTING' || this.phase === 'INTRO') {
      this.pausedFromPhase = this.phase;
      this.phase = 'PAUSED';
    } else if (this.phase === 'PAUSED') {
      this.phase = this.pausedFromPhase;
    }
  }

  private pushToast(text: string, color: string): void {
    if (this.demoMode) return;
    this.toastCounter += 1;
    this.eventToast = { text, color, id: this.toastCounter };
    this.toastTimer = 2.1;
  }

  public stepMultiplayer(
    dtRaw: number,
    p1Input: FighterInput,
    p2Input: FighterInput
  ): void {
    this.step(dtRaw, p1Input, p2Input);
  }

  public step(
    dtRaw: number,
    p1Input: FighterInput,
    p2OverrideInput?: FighterInput
  ): void {
    const dt = Math.min(0.05, Math.max(0.001, dtRaw));
    if (this.phase === 'PAUSED') return;

    this.globalTime += dt;
    this.updateCamera(dt);
    this.updateVfx(dt);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.eventToast = null;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    for (const f of this.fighters) {
      f.trailHp = Math.max(f.hp, f.trailHp - dt * 65);
    }

    if (this.phase === 'INTRO') {
      this.introTimer -= dt;
      if (this.introTimer <= 0.55 && this.bannerText !== 'FIGHT!') {
        this.bannerText = 'FIGHT!';
        this.bannerSubtext = null;
      }
      if (this.introTimer <= 0) {
        this.phase = 'FIGHTING';
        this.bannerText = null;
        this.bannerSubtext = null;
      }
      for (const f of this.fighters) {
        const opp = this.getNearestAliveOpponent(f);
        f.facing = opp.x >= f.x ? 1 : -1;
      }
      return;
    }

    if (this.phase === 'KO_REPLAY') {
      this.stepKoReplay(dt);
      return;
    }

    if (this.phase === 'FINISHED') {
      for (const f of this.fighters) {
        this.stepFinishedPhysics(f, dt);
      }
      return;
    }

    // Active FIGHTING loop
    if (!this.demoMode && (this.mode === 'versus' || this.mode === 'ffa' || this.mode === 'local')) {
      if (!this.koPendingReplay) {
        this.timerSeconds = Math.max(0, this.timerSeconds - dt);
        if (this.timerSeconds <= 0) {
          this.finishMatchByTime();
          return;
        }
      }
    } else if (this.demoMode) {
      // Keep demo fighters topped up so background showcase never ends
      for (const f of this.fighters) {
        if (f.hp < 80) f.hp = f.maxHp;
      }
    }

    const neutralInput: FighterInput = {
      left: false,
      right: false,
      jump: false,
      crouch: false,
      block: false,
      normalAttack: false,
      ability1: false,
      ability2: false,
      ability3: false,
      special: false,
      dodge: false,
    };

    // Handle active Knockout or Wrestler Grapple Cinematic orchestration if running
    if (this.fighters.some((f) => f.knockoutCinematic.active)) {
      this.stepKnockoutCinematic(dt);
      if (!this.demoMode && (this.mode === 'versus' || this.mode === 'local')) this.recordReplayFrame();
      this.stepPracticeMaintenance(dt);
      return;
    }

    if (this.fighters.some((f) => f.grappleCinematic.active)) {
      this.stepWrestlerGrapple(dt);
      if (!this.demoMode && (this.mode === 'versus' || this.mode === 'local') && this.phase === 'FIGHTING') {
        this.recordReplayFrame();
      }
      this.stepPracticeMaintenance(dt);
      return;
    }

    if (this.koPendingReplay) {
      for (const f of this.fighters) {
        this.stepFinishedPhysics(f, dt);
      }
      this.recordReplayFrame();
      this.koLeadoutTimer -= dt;
      if (this.koLeadoutTimer <= 0) {
        this.koPendingReplay = false;
        this.beginKoFinisherReplay(1.55);
      }
      return;
    }

    // Step each alive fighter
    for (const f of this.fighters) {
      if (f.hp <= 0 && f.animState === 'DEFEAT') {
        this.stepFinishedPhysics(f, dt);
        continue;
      }
      const nearestOpp = this.getNearestAliveOpponent(f);
      let input: FighterInput;
      if (f.slot === 'p1') {
        input = this.demoMode
          ? this.computeAiInput(f, nearestOpp, 'normal', dt)
          : this.koPendingReplay
          ? neutralInput
          : p1Input;
      } else {
        input = this.koPendingReplay
          ? neutralInput
          : p2OverrideInput !== undefined
          ? p2OverrideInput
          : this.mode === 'practice' && !this.demoMode
          ? this.computeDummyInput(f, this.p1, dt)
          : this.computeAiInput(f, nearestOpp, this.difficulty, dt);
      }
      this.stepFighter(f, nearestOpp, input, dt);
    }

    this.resolvePushbox();

    // Evaluate combat hits between all pairs with different teamId
    for (const attacker of this.fighters) {
      if (attacker.hp <= 0 || attacker.animState === 'DEFEAT') continue;
      for (const defender of this.fighters) {
        if (defender === attacker || defender.hp <= 0 || defender.animState === 'DEFEAT') continue;
        if (defender.teamId === attacker.teamId) continue;
        this.evaluateCombatHits(attacker, defender);
      }
    }

    if (!this.demoMode && (this.mode === 'versus' || this.mode === 'local')) {
      this.recordReplayFrame();
    }

    this.stepPracticeMaintenance(dt);

    // Notify player when Special becomes ready after cooldown
    if (!this.demoMode && this.mode !== 'local') {
      const p1SpecialAvailable =
        this.p1.cooldowns.special <= 0 &&
        (this.p1.fighterClass !== 'bone_breaker' || this.p1.flow >= 100);
      if (p1SpecialAvailable && !this.specialReadyAnnounced.p1) {
        this.specialReadyAnnounced.p1 = true;
        this.pushToast(
          this.p1.fighterClass === 'wrestler'
            ? 'FINAL EXECUTION ARMED — FLOOR RIVAL FOR [4]!'
            : `${CLASS_DEFINITIONS[this.p1.fighterClass].abilities[4].name.toUpperCase()} READY! [4]`,
          '#F59E0B'
        );
      } else if (!p1SpecialAvailable) {
        this.specialReadyAnnounced.p1 = false;
      }
    }

    // Elimination & victory check
    if (!this.demoMode && this.mode === 'ffa') {
      for (let i = 1; i < this.fighters.length; i++) {
        const bot = this.fighters[i];
        if (bot.hp <= 0 && bot.animState !== 'DEFEAT') {
          bot.animState = 'DEFEAT';
          bot.stateTime = 0;
          bot.stateDuration = 999;
          this.triggerShake(14);
          this.spawnShockwave(bot.x, 30, 16, 160, '#EF4444', 'radial', 4);
          this.spawnCallout(
            bot.x,
            150,
            `${CLASS_DEFINITIONS[bot.fighterClass].name.toUpperCase()} ELIMINATED!`,
            '#EF4444',
            1.3
          );
          this.pushToast(
            `${CLASS_DEFINITIONS[bot.fighterClass].name.toUpperCase()} eliminated!`,
            '#EF4444'
          );
          audioEngine.playKnockoutCrash();
        }
      }

      const living = this.fighters.filter((f) => f.hp > 0 && f.animState !== 'DEFEAT');
      if (this.p1.hp <= 0 || living.length <= 1) {
        this.finishFfaMatch();
        return;
      }
    } else if (
      !this.demoMode &&
      (this.mode === 'versus' || this.mode === 'local') &&
      !this.p1.knockoutCinematic.active &&
      !this.p2.knockoutCinematic.active &&
      !this.p1.grappleCinematic.active &&
      !this.p2.grappleCinematic.active
    ) {
      if (this.p1.hp <= 0 || this.p2.hp <= 0) {
        this.triggerKoLeadout();
      }
    }
  }

  private stepFinishedPhysics(f: FighterState, dt: number): void {
    f.stateTime += dt;
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    if (f.y > 0 || f.vy !== 0) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy -= GRAVITY * dt;
      if (f.y <= 0) {
        f.y = 0;
        f.vy = 0;
        f.vx *= 0.35;
        this.spawnDust(f.x, 0, 6);
      }
    } else {
      f.vx *= Math.pow(0.01, dt);
      f.x += f.vx * dt;
    }
    f.x = clamp(f.x, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
    this.fadeTrails(f, dt);
  }

  private stepFighter(
    f: FighterState,
    opp: FighterState,
    input: FighterInput,
    dt: number
  ): void {
    const def = CLASS_DEFINITIONS[f.fighterClass];

    // Tick cooldowns accurately
    f.cooldowns.normal = Math.max(0, f.cooldowns.normal - dt);
    f.cooldowns.ability1 = Math.max(0, f.cooldowns.ability1 - dt);
    if (f.fighterClass === 'sky_assassin' && f.y <= 0.5) {
      f.cooldowns.ability1 = 0;
    }
    f.cooldowns.ability2 = Math.max(0, f.cooldowns.ability2 - dt);
    if (
      f.fighterClass === 'momentumist' &&
      f.animState !== 'ABILITY_2' &&
      f.cooldowns.ability2 > 0.6 &&
      f.momentumDashResets > 0
    ) {
      f.momentumDashResets = 0;
    }
    f.cooldowns.ability3 = Math.max(0, f.cooldowns.ability3 - dt);
    f.cooldowns.special = Math.max(0, f.cooldowns.special - dt);

    f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    f.counterTimingWindow = Math.max(0, f.counterTimingWindow - dt);
    f.flooredTimer = Math.max(0, f.flooredTimer - dt);
    f.stateTime += dt;

    // Block shield decay (5s from full -> break) & repair (20s total from 0 -> full)
    if (f.animState === 'BLOCK') {
      f.shieldHp = Math.max(0, f.shieldHp - SHIELD_DECAY_PER_SEC * dt);
      if (f.shieldHp <= 0) {
        f.shieldHp = 0;
        f.shieldBroken = true;
        if (this.mode === 'practice' && f.slot === 'p2') {
          this.practiceDummyShieldTimer = 2.5;
        }
        f.animState = 'HIT';
        f.stateTime = 0;
        f.stateDuration = 0.65;
        f.hitFlashTimer = 0.14;
        f.vx = -f.facing * 150;
        this.spawnFlash(f.x + f.facing * 16, f.y + 84, 44, '#EF4444', 8);
        this.spawnSparks(f.x + f.facing * 16, f.y + 84, (-f.facing) as 1 | -1, 12, '#F87171');
        this.spawnCallout(f.x, 162, 'SHIELD BROKEN!', '#F87171', 1.2);
        if (f.slot === 'p1') {
          this.pushToast('Shield Broken! Repairing (20s)...', '#F87171');
        }
        audioEngine.playHeavyPunch();
      }
    } else if (!f.shieldPermanentlyBroken && f.shieldHp < f.maxShield) {
      f.shieldHp = Math.min(f.maxShield, f.shieldHp + SHIELD_REPAIR_PER_SEC * dt);
      if (f.shieldHp >= f.maxShield) {
        f.shieldHp = f.maxShield;
        if (f.shieldBroken) {
          f.shieldBroken = false;
          this.spawnCallout(f.x, 152, 'SHIELD READY', '#38BDF8', 1.0);
          if (f.slot === 'p1') {
            this.pushToast('Block Shield Repaired!', '#38BDF8');
          }
        }
      }
    }

    // Enragement timer (Karate Special: 10s duration, reverts cleanly when 0)
    if (f.enragedTimer > 0) {
      f.enragedTimer = Math.max(0, f.enragedTimer - dt);
      if (Math.random() < dt * 26) {
        this.particles.push({
          x: f.x + (Math.random() - 0.5) * 48,
          y: 12 + Math.random() * 115,
          vx: (Math.random() - 0.5) * 35,
          vy: 75 + Math.random() * 95,
          size: 2.5 + Math.random() * 2.5,
          life: 0.38,
          maxLife: 0.38,
          color: Math.random() > 0.45 ? '#FBBF24' : '#EF4444',
          gravity: -50,
          kind: 'ember',
        });
      }
      if (f.enragedTimer === 0 && f.slot === 'p1') {
        this.pushToast('Enragement Ended', '#94A3B8');
      }
    }

    // Bone Breaker 2s Black Aura timer & ambient shadow particles
    if (f.blackAuraTimer > 0) {
      f.blackAuraTimer = Math.max(0, f.blackAuraTimer - dt);
      if (Math.random() < dt * 24) {
        this.particles.push({
          x: f.x + (Math.random() - 0.5) * 44,
          y: 10 + Math.random() * 112,
          vx: (Math.random() - 0.5) * 42,
          vy: 50 + Math.random() * 75,
          size: 4 + Math.random() * 4,
          life: 0.36,
          maxLife: 0.36,
          color: Math.random() > 0.35 ? 'rgba(15, 23, 42, 0.85)' : 'rgba(148, 163, 184, 0.5)',
          gravity: -35,
          kind: 'smoke',
        });
      }
    }

    // Momentumist Charge (2x speed, 5s) & Human Treadmill (3x speed) dark bluish-blackish aura
    if (f.chargeTimer > 0) {
      f.chargeTimer = Math.max(0, f.chargeTimer - dt);
      if (Math.random() < dt * 28) {
        this.particles.push({
          x: f.x + (Math.random() - 0.5) * 46,
          y: f.y + 10 + Math.random() * 112,
          vx: (Math.random() - 0.5) * 55 - f.vx * 0.14,
          vy: 55 + Math.random() * 85,
          size: 3 + Math.random() * 3.5,
          life: 0.34,
          maxLife: 0.34,
          color: Math.random() > 0.45 ? '#1E3A8A' : Math.random() > 0.4 ? '#020617' : '#38BDF8',
          gravity: -40,
          kind: 'ember',
        });
      }
      if (f.chargeTimer === 0 && f.slot === 'p1') {
        this.pushToast('Charge Aura Ended', '#94A3B8');
      }
    }
    if (f.treadmillSpeedTimer > 0) {
      f.treadmillSpeedTimer = Math.max(0, f.treadmillSpeedTimer - dt);
      if (Math.random() < dt * 30) {
        this.particles.push({
          x: f.x + (Math.random() - 0.5) * 42,
          y: f.y + 8 + Math.random() * 105,
          vx: -f.vx * 0.22 + (Math.random() - 0.5) * 40,
          vy: 45 + Math.random() * 75,
          size: 2.5 + Math.random() * 2.5,
          life: 0.28,
          maxLife: 0.28,
          color: Math.random() > 0.4 ? '#3B82F6' : '#0F172A',
          gravity: 0,
          kind: 'spark',
        });
      }
    }

    // Sky Assassin Sneakish Dagger DoT (5 damage every 1s, capped at 100 total)
    if (f.daggerBleedRemaining > 0 && f.hp > 0) {
      f.daggerBleedTimer -= dt;
      if (f.daggerBleedTimer <= 0) {
        f.daggerBleedTimer += 1.0;
        const tickDmg = Math.min(5, f.daggerBleedRemaining);
        f.daggerBleedRemaining -= tickDmg;
        const actual = Math.min(f.hp, tickDmg);
        f.hp = Math.max(0, f.hp - tickDmg);
        f.hitFlashTimer = 0.07;
        const owner =
          f.daggerAttackerSlot === 'p1'
            ? this.p1
            : f.daggerAttackerSlot === 'p2'
            ? this.p2
            : opp;
        owner.stats.damageDealt += actual;
        this.recordPracticeDamage(
          owner,
          f,
          this.mode === 'practice' ? tickDmg : actual
        );
        this.spawnFlash(f.x, f.y + 78, 28, '#A855F7', 6);
        this.spawnSparks(f.x, f.y + 78, f.facing, 6, '#C084FC');
        this.spawnCallout(
          f.x,
          f.y + 132,
          `-${this.mode === 'practice' ? tickDmg : actual} DAGGER`,
          '#C084FC',
          0.92
        );
        audioEngine.playKnifeSlice();
        if (f.daggerBleedRemaining <= 0) {
          f.daggerAttackerSlot = null;
        }
      }
    }

    // Stun countdown
    if (f.animState === 'STUNNED') {
      f.stunTimer = Math.max(0, f.stunTimer - dt);
      f.vx *= Math.pow(f.y > 0 ? 0.72 : 0.005, dt);
      this.applyGravityAndBounds(f, dt);
      if (f.stunTimer <= 0) {
        f.stunFromQuickPunch = false;
        f.animState = f.y > 0 ? 'JUMP' : 'IDLE';
        f.stateTime = 0;
        f.stateDuration = 0;
      }
      this.fadeTrails(f, dt);
      return;
    }

    // Auto-face opponent in neutral/movement/guard states
    const canTurn =
      f.animState === 'IDLE' ||
      f.animState === 'WALK_FORWARD' ||
      f.animState === 'WALK_BACKWARD' ||
      f.animState === 'CROUCH' ||
      f.animState === 'BLOCK';
    if (canTurn && Math.abs(opp.x - f.x) > 8) {
      f.facing = opp.x >= f.x ? 1 : -1;
    }

    const isGrounded = f.y <= 0.5;
    const isActionable =
      f.animState === 'IDLE' ||
      f.animState === 'WALK_FORWARD' ||
      f.animState === 'WALK_BACKWARD' ||
      f.animState === 'CROUCH' ||
      f.animState === 'BLOCK' ||
      f.animState === 'JUMP';

    // Handle timed animation completion
    if (!isActionable && f.stateTime >= f.stateDuration) {
      if (f.animState === 'ABILITY_3_STANCE') {
        // Timed counter expired without getting hit -> counter failed!
        this.spawnCallout(f.x, 152, 'COUNTER MISSED', '#94A3B8', 0.95);
      }
      if (f.animState === 'NORMAL_ATTACK') {
        f.skyDiveStartY = 0;
      }
      f.animState = isGrounded ? 'IDLE' : 'JUMP';
      f.stateTime = 0;
      f.stateDuration = 0;
    }

    const animSpeed = f.enragedTimer > 0 || f.chargeTimer > 0 || f.treadmillSpeedTimer > 0 ? 1.45 : 1.0;
    const flowSpeedMult =
      f.fighterClass === 'bone_breaker' ? 0.85 + (f.flow / 100) * 0.7 : 1.0;
    const momentumSpeedMult =
      f.treadmillSpeedTimer > 0 && f.chargeTimer > 0
        ? 3.5
        : f.treadmillSpeedTimer > 0
        ? 3.0
        : f.chargeTimer > 0
        ? 2.0
        : 1.0;
    const moveMult = (f.enragedTimer > 0 ? 2.0 : 1.0) * flowSpeedMult * momentumSpeedMult;

    const canCastAbility = isGrounded || f.fighterClass === 'sky_assassin';

    if (isActionable) {
      // 1. Special Ability (4)
      if (input.special && f.cooldowns.special <= 0 && canCastAbility) {
        if (f.brokenHandAbilities.includes('special')) {
          if (f.slot === 'p1') {
            this.pushToast(`${def.abilities[4].name} lost permanently!`, '#F87171');
          }
        } else if (f.fighterClass === 'wrestler' && opp.flooredTimer <= 0) {
          if (f.slot === 'p1') {
            this.pushToast('Final Execution requires a floored opponent!', '#60A5FA');
          }
        } else if (f.fighterClass === 'bone_breaker' && f.flow < 100) {
          if (f.slot === 'p1') {
            this.pushToast('Sinister Judgement requires 100% Flow!', '#94A3B8');
          }
        } else if (!this.tryTriggerBrokenSkull(f)) {
          this.triggerSpecial(f, opp);
        }
      }
      // 2. Ability 3: Hold Off (Wrestler), Flow (Bone Breaker), Sky Teleport (Sky Assassin), or Timed Counter (Boxer / Karate)
      else if (input.ability3 && f.cooldowns.ability3 <= 0 && canCastAbility) {
        if (f.brokenHandAbilities.includes('ability3')) {
          if (f.slot === 'p1') {
            this.pushToast(`${def.abilities[3].name} lost permanently!`, '#F87171');
          }
        } else if (!this.tryTriggerBrokenSkull(f)) {
          f.cooldowns.ability3 = f.maxCooldowns.ability3;
          if (f.fighterClass === 'wrestler') {
            f.animState = 'ABILITY_3_EXECUTE';
            f.stateTime = 0;
            f.stateDuration = 0.46;
            f.hitsDeliveredInMove = 0;
            f.vx = f.facing * 235;
            if (f.slot === 'p1') this.pushToast('HOLD OFF!', def.accentHex);
            audioEngine.playWhoosh(0.95);
          } else if (f.fighterClass === 'bone_breaker') {
            f.flow = Math.min(100, f.flow + 30);
            f.blackAuraTimer = 2.0;
            f.invulnTimer = 0.75;
            f.animState = 'ABILITY_3_EXECUTE';
            f.stateTime = 0;
            f.stateDuration = 0.36;
            f.hitsDeliveredInMove = 0;
            f.vx = f.facing * 255;
            this.spawnShockwave(f.x, 4, 14, 130, '#94A3B8', 'ground', 4);
            this.spawnFlash(f.x, 72, 48, '#CBD5E1', 8);
            this.spawnCallout(f.x, 158, `FLOW ${f.flow}%`, '#E2E8F0', 1.1);
            if (f.slot === 'p1') {
              this.pushToast(
                f.flow >= 100
                  ? 'FLOW 100% — SINISTER JUDGEMENT UNLOCKED!'
                  : `FLOW ${f.flow}% · +30% FLOW · 2s AURA & I-FRAMES`,
                '#94A3B8'
              );
            }
            audioEngine.playDodge();
          } else if (f.fighterClass === 'sky_assassin') {
            // Sky Teleport: instantly teleport super high midair
            this.spawnFlash(f.x, f.y + 68, 52, '#9333EA', 9);
            this.spawnShockwave(f.x, f.y + 68, 12, 120, '#C084FC', 'radial', 4);
            const hDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
            if (hDir !== 0) {
              f.x = clamp(f.x + hDir * 110, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
            }
            f.y = Math.max(f.y, 460);
            f.vy = 140;
            f.vx = 0;
            f.invulnTimer = 0.34;
            f.animState = 'ABILITY_3_EXECUTE';
            f.stateTime = 0;
            f.stateDuration = 0.22;
            f.hitsDeliveredInMove = 0;
            this.spawnFlash(f.x, f.y + 68, 60, '#E9D5FF', 10);
            this.spawnShockwave(f.x, f.y + 68, 14, 145, '#9333EA', 'radial', 4.5);
            this.spawnCallout(f.x, f.y + 136, 'SKY TELEPORT!', '#C084FC', 1.1);
            if (f.slot === 'p1') this.pushToast('SKY TELEPORT!', def.accentHex);
            audioEngine.playDodge();
          } else if (f.fighterClass === 'momentumist') {
            // Human Treadmill: melee engage lunge -> 2 punches, uppercut, axe kick, 3s treadmill run, throw + 3x speed
            f.animState = 'ABILITY_3_EXECUTE';
            f.stateTime = 0;
            f.stateDuration = 0.44;
            f.hitsDeliveredInMove = 0;
            f.vx = f.facing * Math.max(290, 260 * momentumSpeedMult);
            if (f.slot === 'p1') this.pushToast('HUMAN TREADMILL!', def.accentHex);
            audioEngine.playWhoosh(0.95);
          } else {
            f.animState = 'ABILITY_3_STANCE';
            f.stateTime = 0;
            f.stateDuration = 0.42;
            f.counterTimingWindow = 0.38;
            f.vx = 0;
            audioEngine.playWhoosh(1.35);
          }
        }
      }
      // 3. Ability 2 (2)
      else if (input.ability2 && f.cooldowns.ability2 <= 0 && canCastAbility) {
        if (f.brokenHandAbilities.includes('ability2')) {
          if (f.slot === 'p1') {
            this.pushToast(`${def.abilities[2].name} lost permanently!`, '#F87171');
          }
        } else if (!this.tryTriggerBrokenSkull(f)) {
          f.cooldowns.ability2 = f.maxCooldowns.ability2;
          if (f.fighterClass === 'sky_assassin') {
            // Extremial Dash: twice the range of normal dash (0.3s CD, 0 damage)
            const dashDir: 1 | -1 = input.left ? -1 : input.right ? 1 : f.facing;
            f.facing = dashDir;
            f.animState = 'ABILITY_2';
            f.stateTime = 0;
            f.stateDuration = 0.26;
            f.invulnTimer = 0.24;
            f.hitsDeliveredInMove = 0;
            f.vx = dashDir * 1380;
            if (!isGrounded) f.vy = 0;
            this.spawnFlash(f.x, f.y + 64, 40, '#9333EA', 7);
            this.spawnDust(f.x, f.y, 6);
            audioEngine.playDodge();
          } else if (f.fighterClass === 'momentumist') {
            // Momentumal Dash: 2x normal dash range; hitting an enemy stuns 1s, deals 10-20 speed-scaled DMG, resets CD to 0.5s
            const dashDir: 1 | -1 = input.left ? -1 : input.right ? 1 : f.facing;
            f.facing = dashDir;
            f.animState = 'ABILITY_2';
            f.stateTime = 0;
            f.stateDuration = 0.26;
            f.invulnTimer = 0.24;
            f.hitsDeliveredInMove = 0;
            const dashSpeed =
              f.treadmillSpeedTimer > 0
                ? 2000
                : f.chargeTimer > 0
                ? 1690
                : 1380;
            f.vx = dashDir * dashSpeed;
            f.momentumSpeed = dashSpeed;
            if (!isGrounded) f.vy = 0;
            this.spawnFlash(f.x, f.y + 64, 42, '#2563EB', 8);
            this.spawnShockwave(f.x, f.y + 52, 10, 82, '#38BDF8', 'vertical', 3.5);
            this.spawnDust(f.x, f.y, 6);
            audioEngine.playDodge();
          } else {
            if (f.fighterClass === 'bone_breaker') {
              f.flow = Math.max(0, f.flow - 25);
            }
            f.animState = 'ABILITY_2';
            f.stateTime = 0;
            f.stateDuration =
              (f.fighterClass === 'boxer'
                ? 0.66
                : f.fighterClass === 'wrestler' || f.fighterClass === 'bone_breaker'
                ? 0.44
                : 0.42) / animSpeed;
            f.hitsDeliveredInMove = 0;
            f.vx =
              f.facing *
              (f.fighterClass === 'boxer'
                ? 130
                : f.fighterClass === 'wrestler' || f.fighterClass === 'bone_breaker'
                ? 240
                : 210);
            const abName = def.abilities[2].name.toUpperCase();
            if (f.slot === 'p1') this.pushToast(`${abName}!`, def.accentHex);
            audioEngine.playWhoosh(1.1);
          }
        }
      }
      // 4. Ability 1 (1)
      else if (input.ability1 && f.cooldowns.ability1 <= 0 && canCastAbility) {
        if (f.brokenHandAbilities.includes('ability1')) {
          if (f.slot === 'p1') {
            this.pushToast(`${def.abilities[1].name} lost permanently!`, '#F87171');
          }
        } else if (!this.tryTriggerBrokenSkull(f)) {
          f.cooldowns.ability1 = f.maxCooldowns.ability1;
          if (f.fighterClass === 'sky_assassin') {
            // Aerial: jump into the sky & push enemies away (no damage)
            const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
            f.animState = 'ABILITY_1';
            f.stateTime = 0;
            f.stateDuration = 0.34;
            f.hitsDeliveredInMove = 1;
            const isAirborne = f.y > 15;
            if (isAirborne) {
              f.y = Math.max(f.y, 15);
              f.vy = Math.max(f.vy, 0) + 1380;
              f.cooldowns.ability1 = 1.5; // Short cooldown when used in midair
            } else {
              f.y = 0;
              f.vy = 1280;
              f.cooldowns.ability1 = 0; // Available every time on ground!
            }
            f.vx = moveDir !== 0 ? moveDir * 260 : f.facing * 90;
            this.spawnShockwave(f.x, f.y + 42, 16, 210, '#A855F7', 'radial', 5);
            this.spawnDust(f.x, f.y, 10);
            if (
              opp.invulnTimer <= 0 &&
              !opp.knockoutCinematic.active &&
              !opp.grappleCinematic.active &&
              Math.abs(opp.x - f.x) <= 230 &&
              Math.abs(opp.y - f.y) <= 170
            ) {
              const pushDir: 1 | -1 = opp.x >= f.x ? 1 : -1;
              const oppBlocking = opp.animState === 'BLOCK' && opp.facing !== pushDir;
              opp.vx = pushDir * (oppBlocking ? 400 : 760);
              if (!oppBlocking && opp.animState !== 'STUNNED') {
                opp.animState = 'HIT';
                opp.stateTime = 0;
                opp.stateDuration = 0.24;
              }
              this.spawnSparks(opp.x, opp.y + 72, pushDir, 10, '#C084FC');
              this.spawnCallout(opp.x, opp.y + 146, 'AERIAL PUSH!', '#C084FC', 1.05);
            }
            if (f.slot === 'p1') this.pushToast('AERIAL!', def.accentHex);
            audioEngine.playWhoosh(0.85);
          } else if (f.fighterClass === 'momentumist') {
            // Charge: 2x speed & dark bluish-blackish aura for 5 seconds
            f.animState = 'ABILITY_1';
            f.stateTime = 0;
            f.stateDuration = 0.28;
            f.hitsDeliveredInMove = 1;
            f.chargeTimer = 5.0;
            this.spawnShockwave(f.x, f.y + 12, 14, 155, '#1D4ED8', 'ground', 5);
            this.spawnFlash(f.x, f.y + 72, 62, '#2563EB', 10);
            this.spawnCallout(f.x, f.y + 158, 'CHARGE! 2x SPEED', '#60A5FA', 1.2);
            if (f.slot === 'p1') this.pushToast('CHARGE! 2x SPEED & AURA (5s)', '#2563EB');
            audioEngine.playEnragement();
          } else {
            if (f.fighterClass === 'bone_breaker') {
              f.flow = Math.max(0, f.flow - 25);
            }
            f.animState = 'ABILITY_1';
            f.stateTime = 0;
            f.stateDuration =
              (f.fighterClass === 'boxer'
                ? 0.42
                : f.fighterClass === 'wrestler' || f.fighterClass === 'bone_breaker'
                ? 0.44
                : 0.48) / animSpeed;
            f.hitsDeliveredInMove = 0;
            f.vx =
              f.facing *
              (f.fighterClass === 'wrestler' || f.fighterClass === 'bone_breaker' ? 245 : 165);
            const abName = def.abilities[1].name.toUpperCase();
            if (f.slot === 'p1') this.pushToast(`${abName}!`, def.accentHex);
            audioEngine.playWhoosh(0.92);
          }
        }
      }
      // 5. Normal Attack (Left Mouse Click)
      else if (input.normalAttack && f.cooldowns.normal <= 0) {
        f.cooldowns.normal = f.maxCooldowns.normal / animSpeed;
        f.animState = 'NORMAL_ATTACK';
        f.stateTime = 0;
        f.subStep += 1;
        f.hitsDeliveredInMove = 0;
        if (f.fighterClass === 'momentumist') {
          const speedFloor =
            f.treadmillSpeedTimer > 0 && f.chargeTimer > 0
              ? 750
              : f.treadmillSpeedTimer > 0
              ? 690
              : f.chargeTimer > 0
              ? 540
              : 0;
          f.momentumSpeed = Math.max(Math.abs(f.vx), speedFloor);
        }
        if (f.fighterClass === 'sky_assassin' && !isGrounded) {
          f.skyDiveStartY = f.y;
          f.stateDuration = 0.5 / animSpeed;
          const dxOpp = opp.x - f.x;
          if (Math.abs(dxOpp) > 8) f.facing = dxOpp >= 0 ? 1 : -1;
          f.vy = -1550;
          f.vx = Math.abs(dxOpp) < 320 ? clamp(dxOpp / 0.22, -460, 460) : f.facing * 360;
        } else {
          f.skyDiveStartY = 0;
          f.stateDuration = (f.fighterClass === 'boxer' ? 0.3 : 0.32) / animSpeed;
          if (isGrounded) {
            if (f.fighterClass === 'momentumist') {
              f.vx = Math.abs(f.vx) > 40 ? f.vx * 0.72 : f.facing * 75;
            } else {
              f.vx = f.facing * 75;
            }
          }
        }
        audioEngine.playWhoosh(1.22);
      }
      // 6. Dodge (Shift / Space / AI evasion)
      else if (input.dodge && isGrounded) {
        const dir = input.left ? -1 : input.right ? 1 : -f.facing;
        f.animState = 'DODGE';
        f.stateTime = 0;
        f.stateDuration = 0.28;
        f.invulnTimer = 0.24;
        f.vx = dir * 640 * (f.enragedTimer > 0 ? 1.3 : 1);
        this.spawnDust(f.x, 0, 6);
        audioEngine.playDodge();
      }
      // 7. Block (F or Down Arrow) — disabled while shield is broken
      else if (
        input.block &&
        isGrounded &&
        !f.shieldBroken &&
        !f.shieldPermanentlyBroken &&
        f.shieldHp > 0
      ) {
        f.animState = 'BLOCK';
        f.vx = 0;
      }
      // 8. Crouch (S)
      else if (input.crouch && isGrounded) {
        f.animState = 'CROUCH';
        f.vx = 0;
      }
      // 9. Jump (W or Up Arrow)
      else if (input.jump && isGrounded) {
        f.vy = def.jumpVelocity;
        f.y = 1;
        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        f.vx = dir * def.walkSpeed * moveMult * 0.9;
        f.animState = 'JUMP';
        f.stateTime = 0;
        this.spawnDust(f.x, 0, 6);
        audioEngine.playWhoosh(1.25);
      }
      // 10. Horizontal 2D Movement (A / D or Left / Right Arrows)
      else if (isGrounded) {
        const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (dir !== 0) {
          const forward = dir === f.facing;
          const spd = (forward ? def.walkSpeed : def.backSpeed) * moveMult;
          f.vx = dir * spd;
          f.animState = forward ? 'WALK_FORWARD' : 'WALK_BACKWARD';
        } else {
          f.vx = 0;
          f.animState = 'IDLE';
        }
      } else {
        const airDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (airDir !== 0) {
          f.vx = clamp(f.vx + airDir * 720 * dt, -340 * moveMult, 340 * moveMult);
        }
      }
    } else {
      if (
        isGrounded &&
        f.animState !== 'DODGE' &&
        !((f.fighterClass === 'sky_assassin' || f.fighterClass === 'momentumist') && f.animState === 'ABILITY_2')
      ) {
        f.vx *= Math.pow(0.004, dt);
      }
    }

    this.applyGravityAndBounds(f, dt);
    this.recordTrails(f, dt);
    this.fadeTrails(f, dt);
  }

  private applyGravityAndBounds(f: FighterState, dt: number): void {
    f.x += f.vx * dt;
    const airDashHover =
      (f.fighterClass === 'sky_assassin' || f.fighterClass === 'momentumist') &&
      f.animState === 'ABILITY_2';
    if (!airDashHover && (f.y > 0 || f.vy !== 0)) {
      f.y += f.vy * dt;
      f.vy -= GRAVITY * dt;
      if (f.y <= 0) {
        f.y = 0;
        f.vy = 0;
        this.spawnDust(f.x, 0, 5);
        if (f.animState === 'JUMP') {
          f.animState = 'IDLE';
          f.stateTime = 0;
        }
      }
    }
    f.x = clamp(f.x, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
  }

  private tryTriggerBrokenSkull(f: FighterState): boolean {
    if (!f.brokenSkull || Math.random() >= 0.25) return false;
    f.animState = 'STUNNED';
    f.stunTimer = 1.0;
    f.stunFromQuickPunch = false;
    f.stateTime = 0;
    f.stateDuration = 1.0;
    f.vx = 0;
    this.spawnFlash(f.x, f.y + 114, 42, '#EF4444', 8);
    this.spawnCallout(f.x, 168, 'BROKEN SKULL! 1s STUN', '#F87171', 1.15);
    if (f.slot === 'p1') {
      this.pushToast('Broken Skull triggered — Stunned for 1s!', '#EF4444');
    }
    audioEngine.playStun();
    return true;
  }

  private triggerSpecial(attacker: FighterState, defender: FighterState): void {
    attacker.cooldowns.special = attacker.maxCooldowns.special;
    attacker.animState = 'SPECIAL';
    attacker.stateTime = 0;
    attacker.invulnTimer = 0.6;
    attacker.hitsDeliveredInMove = 0;

    if (attacker.fighterClass === 'boxer') {
      // Boxer Special: KNOCKOUT (50 HP)
      attacker.facing = defender.x >= attacker.x ? 1 : -1;
      attacker.stateDuration = 0.68;
      attacker.vx = attacker.facing * 420;
      this.camera.cinematicDim = 0.85;
      this.spawnShockwave(attacker.x + attacker.facing * 26, 86, 18, 125, '#EF4444', 'vertical', 5);
      this.pushToast('KNOCKOUT!', '#EF4444');
      this.spawnCallout(attacker.x, 162, 'KNOCKOUT!', '#F59E0B', 1.35);
      audioEngine.playWhoosh(0.68);
    } else if (attacker.fighterClass === 'wrestler') {
      // Wrestler Special: FINAL EXECUTION (100 HP, Floored Only!)
      attacker.facing = defender.x >= attacker.x ? 1 : -1;
      attacker.invulnTimer = 3.5;
      if (defender.animState === 'BLOCK') {
        this.permanentlyBreakShield(defender, attacker.facing, defender.x, defender.y + 84);
      }
      this.spawnFlash(attacker.x, 75, 56, '#3B82F6', 10);
      attacker.x = clamp(defender.x - attacker.facing * 44, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
      this.spawnFlash(attacker.x, 75, 62, '#60A5FA', 10);
      this.pushToast('FINAL EXECUTION!', '#3B82F6');
      this.spawnCallout(attacker.x, 175, 'FINAL EXECUTION!', '#60A5FA', 1.35);
      this.beginWrestlerGrapple(attacker, defender, 'EXECUTION');
    } else if (attacker.fighterClass === 'bone_breaker') {
      // Bone Breaker Special: SINISTER JUDGEMENT (115 HP, Requires 100% Flow!)
      attacker.flow = Math.max(0, attacker.flow - 25);
      attacker.facing = defender.x >= attacker.x ? 1 : -1;
      attacker.stateDuration = 0.56;
      attacker.invulnTimer = 0.8;
      attacker.vx = attacker.facing * 420;
      this.camera.cinematicDim = 0.72;
      this.spawnShockwave(attacker.x + attacker.facing * 24, 82, 16, 120, '#94A3B8', 'vertical', 4.5);
      this.pushToast('SINISTER JUDGEMENT!', '#94A3B8');
      this.spawnCallout(attacker.x, 166, 'SINISTER JUDGEMENT!', '#E2E8F0', 1.35);
      audioEngine.playWhoosh(0.7);
    } else if (attacker.fighterClass === 'sky_assassin') {
      // Sky Assassin Special: SNEAKISH DAGGER (instant throw, 5 dmg/sec capped at 100)
      attacker.facing = defender.x >= attacker.x ? 1 : -1;
      attacker.stateDuration = 0.36;
      attacker.invulnTimer = 0.45;
      attacker.vx = 0;
      if (defender.animState === 'BLOCK') {
        this.permanentlyBreakShield(defender, attacker.facing, defender.x, defender.y + 84);
        if (this.mode === 'practice' && defender.slot === 'p2') {
          this.practiceDummyShieldTimer = 2.5;
        }
      }
      // Instant purple dagger beam particles from attacker to opponent
      const sx = attacker.x + attacker.facing * 24;
      const sy = attacker.y + 86;
      const tx = defender.x;
      const ty = defender.y + 82;
      for (let i = 0; i <= 10; i++) {
        const pt = i / 10;
        this.particles.push({
          x: lerp(sx, tx, pt),
          y: lerp(sy, ty, pt),
          vx: attacker.facing * 180,
          vy: (Math.random() - 0.5) * 40,
          size: 3.5,
          life: 0.24,
          maxLife: 0.24,
          color: i % 2 === 0 ? '#E9D5FF' : '#9333EA',
          gravity: 0,
          kind: 'slice',
        });
      }
      const initialDmg = 5;
      const actual = Math.min(defender.hp, initialDmg);
      defender.hp = Math.max(0, defender.hp - initialDmg);
      attacker.stats.damageDealt += actual;
      attacker.stats.abilitiesLanded += 1;
      this.recordPracticeDamage(
        attacker,
        defender,
        this.mode === 'practice' ? initialDmg : actual
      );
      defender.daggerBleedRemaining = 95;
      defender.daggerBleedTimer = 1.0;
      defender.daggerAttackerSlot = attacker.slot;
      defender.hitFlashTimer = 0.14;
      this.triggerShake(9);
      this.spawnFlash(tx, ty, 58, '#A855F7', 10);
      this.spawnShockwave(tx, ty, 12, 115, '#9333EA', 'radial', 4);
      this.spawnSparks(tx, ty, attacker.facing, 14, '#E9D5FF');
      this.spawnCallout(tx, defender.y + 154, 'SNEAKISH DAGGER! -5 (5/s)', '#C084FC', 1.2);
      this.pushToast('SNEAKISH DAGGER! 5 DMG/sec (100 Cap)', '#A855F7');
      audioEngine.playKnifeSlice();
    } else if (attacker.fighterClass === 'momentumist') {
      // Momentumist Special: OBLITERATION RAM (Full Moon Cinematic!)
      this.beginObliterationRam(attacker, defender);
    } else {
      // Karate Special: ENRAGEMENT (10s duration -> 3x damage, 2x move speed, faster attacks, 2D aura)
      attacker.stateDuration = 0.45;
      attacker.enragedTimer = 10.0;
      attacker.vx = 0;
      this.triggerShake(11);
      this.spawnShockwave(attacker.x, 4, 18, 185, '#EF4444', 'ground', 6);
      this.spawnShockwave(attacker.x, 76, 16, 150, '#FBBF24', 'radial', 4);
      this.spawnFlash(attacker.x, 76, 92, '#F59E0B', 12);
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        this.particles.push({
          x: attacker.x,
          y: 66,
          vx: Math.cos(a) * (190 + Math.random() * 190),
          vy: Math.sin(a) * (190 + Math.random() * 190) + 60,
          size: 3 + Math.random() * 3,
          life: 0.48,
          maxLife: 0.48,
          color: i % 2 === 0 ? '#FBBF24' : '#EF4444',
          gravity: 160,
          kind: 'ember',
        });
      }
      this.pushToast('ENRAGEMENT ACTIVE · 3x DAMAGE · 2x SPEED!', '#EF4444');
      this.spawnCallout(attacker.x, 168, 'ENRAGED!', '#EF4444', 1.4);
      audioEngine.playEnragement();

      // If opponent is blocking when Enragement erupts nearby, their block permanently breaks
      if (
        defender.animState === 'BLOCK' &&
        Math.abs(defender.x - attacker.x) <= 200 &&
        Math.abs(defender.y - attacker.y) <= 130
      ) {
        this.permanentlyBreakShield(defender, attacker.facing, defender.x, defender.y + 84);
      }
    }
  }

  private permanentlyBreakShield(
    defender: FighterState,
    hitDir: 1 | -1,
    impactX: number,
    impactY: number
  ): void {
    defender.shieldHp = 0;
    defender.shieldBroken = true;
    defender.shieldPermanentlyBroken = true;
    defender.animState = 'HIT';
    defender.stateTime = 0;
    defender.stateDuration = 0.55;
    defender.hitFlashTimer = 0.16;
    defender.vx = hitDir * 210;
    this.spawnFlash(impactX, impactY, 58, '#EF4444', 10);
    this.spawnShockwave(impactX, impactY, 14, 110, '#EF4444', 'vertical', 4);
    this.spawnSparks(impactX, impactY, hitDir, 18, '#EF4444');
    this.spawnCallout(defender.x, 178, 'BLOCK SHATTERED!', '#EF4444', 1.3);
    this.pushToast(
      defender.slot === 'p1'
        ? 'Your Block Permanently Broke for This Round!'
        : "Opponent's Block Permanently Broke!",
      '#EF4444'
    );
    audioEngine.playHeavyPunch();
  }

  private resolvePushbox(): void {
    const n = this.fighters.length;
    for (let i = 0; i < n; i++) {
      const a = this.fighters[i];
      if (a.animState === 'DEFEAT' || a.hp <= 0) continue;
      if (
        a.animState === 'DODGE' ||
        ((a.fighterClass === 'sky_assassin' || a.fighterClass === 'momentumist') && a.animState === 'ABILITY_2')
      ) {
        continue;
      }
      for (let j = i + 1; j < n; j++) {
        const b = this.fighters[j];
        if (b.animState === 'DEFEAT' || b.hp <= 0) continue;
        if (
          b.animState === 'DODGE' ||
          ((b.fighterClass === 'sky_assassin' || b.fighterClass === 'momentumist') && b.animState === 'ABILITY_2')
        ) {
          continue;
        }
        if (Math.abs(a.y - b.y) > 85) continue;
        const minSpacing = 64;
        const dx = b.x - a.x;
        const absDx = Math.abs(dx);
        if (absDx < minSpacing) {
          const push = (minSpacing - absDx) * 0.5;
          const dir = dx >= 0 ? 1 : -1;
          a.x = clamp(a.x - dir * push, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
          b.x = clamp(b.x + dir * push, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        }
      }
    }
  }

  private evaluateCombatHits(attacker: FighterState, defender: FighterState): void {
    const isAttacking =
      attacker.animState === 'NORMAL_ATTACK' ||
      (attacker.animState === 'ABILITY_1' &&
        attacker.fighterClass !== 'sky_assassin' &&
        attacker.fighterClass !== 'momentumist') ||
      (attacker.animState === 'ABILITY_2' && attacker.fighterClass !== 'sky_assassin') ||
      (attacker.animState === 'ABILITY_3_EXECUTE' &&
        attacker.fighterClass !== 'bone_breaker' &&
        attacker.fighterClass !== 'sky_assassin') ||
      (attacker.animState === 'SPECIAL' &&
        (attacker.fighterClass === 'boxer' || attacker.fighterClass === 'bone_breaker'));

    if (!isAttacking || defender.invulnTimer > 0) return;

    const progress =
      attacker.stateDuration > 0 ? attacker.stateTime / attacker.stateDuration : 0;

    // Determine multi-hit window & whether this hit step has already been delivered
    let activeNow = false;
    let reach = 104;
    let baseDamage = 6;
    let stunDuration = 0;
    let knockbackX = 180;
    let knockbackY = 0;
    let isBlockable = true;
    let blockDamageRatio = 0; // 0 = fully blocked, 0.4 = chips block
    let isHeavy = false;
    let isKick = false;
    let isSlice = false;

    let isFourthQuickPunch = false;
    const nextQuickPunchCount = attacker.quickPunchCount + 1;

    if (attacker.animState === 'NORMAL_ATTACK') {
      const isSkyDive = attacker.fighterClass === 'sky_assassin' && attacker.skyDiveStartY > 0;
      activeNow = isSkyDive
        ? progress >= 0.08 && progress <= 0.94 && attacker.hitsDeliveredInMove === 0
        : progress >= 0.26 && progress <= 0.62 && attacker.hitsDeliveredInMove === 0;
      reach =
        attacker.fighterClass === 'karate' && attacker.subStep % 2 === 1
          ? 120
          : isSkyDive
          ? 124
          : 104;
      if (attacker.fighterClass === 'sky_assassin') {
        const effectiveHeight = Math.max(attacker.y, attacker.skyDiveStartY);
        const heightRatio = clamp(effectiveHeight / 450, 0, 1);
        baseDamage = Math.round(10 + heightRatio * 90);
        isHeavy = baseDamage >= 55;
      } else if (attacker.fighterClass === 'momentumist') {
        const speedRatio = clamp(attacker.momentumSpeed / 690, 0, 1);
        baseDamage = Math.round(4 + speedRatio * 4);
      } else {
        baseDamage =
          attacker.fighterClass === 'boxer'
            ? 10
            : attacker.fighterClass === 'wrestler'
            ? 2
            : attacker.fighterClass === 'bone_breaker'
            ? 4
            : 6;
      }
      stunDuration = 0.5;
      isFourthQuickPunch = nextQuickPunchCount >= 4;
      if (isFourthQuickPunch) {
        baseDamage += 4;
        knockbackX = 1080;
        knockbackY = 470;
        isHeavy = true;
      } else {
        knockbackX = attacker.fighterClass === 'wrestler' ? 130 : 175;
      }
      isBlockable = true;
      blockDamageRatio = 0; // Normal attacks completely blocked!
      isKick = attacker.fighterClass === 'karate' && attacker.subStep % 2 === 1;
    } else if (attacker.animState === 'ABILITY_1') {
      activeNow = progress >= 0.28 && progress <= 0.65 && attacker.hitsDeliveredInMove === 0;
      if (attacker.fighterClass === 'boxer') {
        // Left Hook: 15 HP
        reach = 114;
        baseDamage = 15;
        knockbackX = 290;
        isHeavy = true;
        blockDamageRatio = 0.4;
      } else if (attacker.fighterClass === 'wrestler') {
        // Flooring Skydive: 20 HP + 5s horizontal floor stun
        reach = 128;
        baseDamage = 20;
        knockbackX = 220;
        isHeavy = true;
        blockDamageRatio = 0.4;
      } else if (attacker.fighterClass === 'bone_breaker') {
        // Neck Hold: 15 HP + 1s stun
        reach = 128;
        baseDamage = 15;
        knockbackX = 210;
        isHeavy = true;
        blockDamageRatio = 0.4;
      } else {
        // Karate Kick: 10 HP + 2s stun
        reach = 134;
        baseDamage = 10;
        stunDuration = 2.0;
        knockbackX = 250;
        isHeavy = true;
        isKick = true;
        blockDamageRatio = 0.4;
      }
    } else if (attacker.animState === 'ABILITY_2') {
      if (attacker.fighterClass === 'boxer') {
        // Boxer Barrage: 3 rapid punches (7 + 7 + 7 = 21 HP) + 1s stun on final punch
        const expectedStep = Math.floor(progress * 3);
        const stepLocal = (progress * 3) % 1;
        if (
          attacker.hitsDeliveredInMove === expectedStep &&
          expectedStep < 3 &&
          stepLocal >= 0.28 &&
          stepLocal <= 0.78
        ) {
          activeNow = true;
        }
        reach = 112;
        baseDamage = 7;
        stunDuration = expectedStep === 2 ? 1.0 : 0;
        knockbackX = expectedStep === 2 ? 260 : 65;
        isHeavy = expectedStep === 2;
        blockDamageRatio = 0.4;
      } else if (attacker.fighterClass === 'wrestler') {
        // Hypnotising Headlock: 10 HP (3s headlock stun -> throw across arena -> 2s stun)
        activeNow = progress >= 0.24 && progress <= 0.68 && attacker.hitsDeliveredInMove === 0;
        reach = 126;
        baseDamage = 10;
        knockbackX = 260;
        isHeavy = true;
        blockDamageRatio = 0.4;
      } else if (attacker.fighterClass === 'bone_breaker') {
        // Hand Break: 23 HP + Broken Hand (disables random ability)
        activeNow = progress >= 0.24 && progress <= 0.68 && attacker.hitsDeliveredInMove === 0;
        reach = 126;
        baseDamage = 23;
        knockbackX = 260;
        isHeavy = true;
        blockDamageRatio = 0.4;
      } else if (attacker.fighterClass === 'momentumist') {
        // Momentumal Dash: 10-20 speed-scaled damage, 1s stun, resets CD to 0.5s on collision
        activeNow = attacker.hitsDeliveredInMove === 0;
        reach = 74;
        const speedRatio = clamp((attacker.momentumSpeed - 1380) / 620, 0, 1);
        baseDamage = Math.round(10 + speedRatio * 10);
        stunDuration = 1.0;
        knockbackX = 280;
        isHeavy = true;
        blockDamageRatio = 0.4;
      } else {
        // Karate Knife Strike: 20 HP + visible motion trail
        activeNow = progress >= 0.28 && progress <= 0.68 && attacker.hitsDeliveredInMove === 0;
        reach = 124;
        baseDamage = 20;
        knockbackX = 290;
        isHeavy = true;
        isSlice = true;
        blockDamageRatio = 0.45;
      }
    } else if (attacker.animState === 'ABILITY_3_EXECUTE') {
      if (attacker.fighterClass === 'boxer') {
        // Punching Counter: Left Hook (10) + Right Hook (10) + Uppercut (10) = 30 HP
        const expectedStep = Math.floor(progress * 3);
        const stepLocal = (progress * 3) % 1;
        if (
          attacker.hitsDeliveredInMove === expectedStep &&
          expectedStep < 3 &&
          stepLocal >= 0.22 &&
          stepLocal <= 0.85
        ) {
          activeNow = true;
        }
        reach = 135;
        baseDamage = 10;
        knockbackX = expectedStep === 2 ? 320 : 50;
        knockbackY = expectedStep === 2 ? 320 : 0;
        isBlockable = false;
        isHeavy = true;
      } else if (attacker.fighterClass === 'wrestler') {
        // Hold Off: 25 HP (2s head grab -> tornado spin -> launch out -> groundslam -> 2s stun)
        activeNow = progress >= 0.24 && progress <= 0.68 && attacker.hitsDeliveredInMove === 0;
        reach = 128;
        baseDamage = 25;
        knockbackX = 280;
        isHeavy = true;
        blockDamageRatio = 0.4;
      } else if (attacker.fighterClass === 'momentumist') {
        // Human Treadmill engage
        activeNow = progress >= 0.16 && progress <= 0.72 && attacker.hitsDeliveredInMove === 0;
        reach = 132;
        baseDamage = 36;
        knockbackX = 240;
        isHeavy = true;
        blockDamageRatio = 0.4;
      } else {
        // Karate Counter Kick: 15 HP
        activeNow = progress >= 0.22 && progress <= 0.7 && attacker.hitsDeliveredInMove === 0;
        reach = 142;
        baseDamage = 15;
        knockbackX = 360;
        knockbackY = 210;
        isBlockable = false;
        isHeavy = true;
        isKick = true;
      }
    } else if (attacker.animState === 'SPECIAL' && attacker.fighterClass === 'boxer') {
      // Boxer Knockout: 80 HP + Broken Skull + dramatic 4-phase ring-out cinematic
      activeNow = progress >= 0.26 && progress <= 0.68 && attacker.hitsDeliveredInMove === 0;
      reach = 142;
      baseDamage = 80;
      isBlockable = false;
      isHeavy = true;
    } else if (attacker.animState === 'SPECIAL' && attacker.fighterClass === 'bone_breaker') {
      // Bone Breaker Sinister Judgement: 115 HP + Ricochet Catch Slam + Skull Break + 10s stun
      activeNow = progress >= 0.22 && progress <= 0.72 && attacker.hitsDeliveredInMove === 0;
      reach = 148;
      baseDamage = 115;
      isBlockable = false;
      isHeavy = true;
    }

    if (!activeNow) return;

    // Range & height overlap check
    const isMomentumDash =
      attacker.fighterClass === 'momentumist' && attacker.animState === 'ABILITY_2';
    const backReach = isMomentumDash ? 34 : -6;
    const hitLeft = attacker.facing === 1 ? attacker.x - backReach : attacker.x - reach;
    const hitRight = attacker.facing === 1 ? attacker.x + reach : attacker.x + backReach;
    const hitBottom = attacker.y + (defender.flooredTimer > 0 ? 0 : 30);
    const hitTop = attacker.y + 138;

    const defHalfW = 30;
    const defHeight =
      defender.flooredTimer > 0 && defender.animState === 'STUNNED'
        ? 64
        : defender.animState === 'CROUCH'
        ? 88
        : 138;
    const overlapsX = hitLeft <= defender.x + defHalfW && hitRight >= defender.x - defHalfW;
    const overlapsY = hitBottom <= defender.y + defHeight && hitTop >= defender.y;

    if (!overlapsX || !overlapsY) return;

    // Register this hit index so it can NEVER trigger twice!
    attacker.hitsDeliveredInMove += 1;

    if (isMomentumDash) {
      attacker.vx *= 0.25;
      this.spawnShockwave(defender.x, defender.y + 72, 12, 118, '#2563EB', 'radial', 4);
      if (attacker.momentumDashResets < 3) {
        attacker.momentumDashResets += 1;
        attacker.cooldowns.ability2 = 0.5;
        if (attacker.slot === 'p1') {
          this.pushToast(
            `MOMENTAL DASH HIT! Reset ${attacker.momentumDashResets}/3 (0.5s)`,
            '#38BDF8'
          );
        }
      } else {
        attacker.momentumDashResets = 0;
        attacker.cooldowns.ability2 = attacker.maxCooldowns.ability2;
        if (attacker.slot === 'p1') {
          this.pushToast('MOMENTAL DASH HIT! Max 3 Resets Used — 5s Cooldown!', '#F59E0B');
        }
      }
    }

    const impactX = (Math.max(hitLeft, defender.x - defHalfW) + Math.min(hitRight, defender.x + defHalfW)) * 0.5;
    const impactY = defender.y + (defender.flooredTimer > 0 ? 32 : 88);

    // 1. Check Timed Counter Window (Ability 3)!
    if (
      defender.animState === 'ABILITY_3_STANCE' &&
      defender.counterTimingWindow > 0 &&
      attacker.animState !== 'SPECIAL' &&
      (attacker.animState !== 'ABILITY_3_EXECUTE' || attacker.fighterClass === 'wrestler')
    ) {
      this.triggerSuccessfulCounter(defender, attacker, impactX, impactY);
      return;
    }

    // 2. Check Blocking (F / Down Arrow)
    const isBlocking =
      defender.animState === 'BLOCK' && defender.facing !== attacker.facing;
    if (isBlocking && isBlockable) {
      defender.stats.attacksBlocked += 1;
      const mult = attacker.enragedTimer > 0 ? 3 : 1;
      const chip = Math.round(baseDamage * mult * blockDamageRatio);
      if (chip > 0) {
        defender.hp = Math.max(0, defender.hp - chip);
        attacker.stats.damageDealt += chip;
        this.recordPracticeDamage(attacker, defender, chip);
      }
      defender.vx = attacker.facing * Math.max(120, knockbackX * 0.55);
      this.spawnFlash(impactX, impactY, 32, '#CBD5E1', 6);
      this.spawnSparks(impactX, impactY, attacker.facing, 7, '#E2E8F0');
      this.spawnCallout(defender.x, 146, chip > 0 ? `CHIP -${chip}` : 'BLOCKED', '#94A3B8', 0.95);
      this.hitstopTimer = 0.035;
      audioEngine.playBlock();
      return;
    }

    // Wrestler Grapple Abilities (Flooring Skydive, Hypnotising Headlock, Hold Off)
    if (
      attacker.fighterClass === 'wrestler' &&
      (attacker.animState === 'ABILITY_1' ||
        attacker.animState === 'ABILITY_2' ||
        attacker.animState === 'ABILITY_3_EXECUTE')
    ) {
      attacker.stats.abilitiesLanded += 1;
      const kind =
        attacker.animState === 'ABILITY_1'
          ? 'SKYDIVE'
          : attacker.animState === 'ABILITY_2'
          ? 'HEADLOCK'
          : 'HOLD_OFF';
      this.beginWrestlerGrapple(attacker, defender, kind);
      return;
    }

    // Bone Breaker Grapple Abilities (Neck Hold, Hand Break, Sinister Judgement)
    if (
      attacker.fighterClass === 'bone_breaker' &&
      (attacker.animState === 'ABILITY_1' ||
        attacker.animState === 'ABILITY_2' ||
        attacker.animState === 'SPECIAL')
    ) {
      attacker.stats.abilitiesLanded += 1;
      if (attacker.animState === 'SPECIAL' && defender.animState === 'BLOCK') {
        this.permanentlyBreakShield(defender, attacker.facing, impactX, impactY);
        if (this.mode === 'practice' && defender.slot === 'p2') {
          this.practiceDummyShieldTimer = 2.5;
        }
      }
      const kind =
        attacker.animState === 'ABILITY_1'
          ? 'NECK_HOLD'
          : attacker.animState === 'ABILITY_2'
          ? 'HAND_BREAK'
          : 'SINISTER_JUDGEMENT';
      this.beginWrestlerGrapple(attacker, defender, kind);
      return;
    }

    // Momentumist Human Treadmill Grapple
    if (attacker.fighterClass === 'momentumist' && attacker.animState === 'ABILITY_3_EXECUTE') {
      attacker.stats.abilitiesLanded += 1;
      this.beginWrestlerGrapple(attacker, defender, 'HUMAN_TREADMILL');
      return;
    }

    // 3. Apply Enragement 3x multiplier cleanly
    if (attacker.animState === 'NORMAL_ATTACK') {
      attacker.quickPunchCount = isFourthQuickPunch ? 0 : nextQuickPunchCount;
    }
    const damageMult = attacker.enragedTimer > 0 ? 3 : 1;
    const finalDamage = baseDamage * damageMult;

    // Clamp HP cleanly to [0, MAX_HP] — never negative!
    const actualDamage = Math.min(defender.hp, finalDamage);
    defender.hp = Math.max(0, defender.hp - finalDamage);
    attacker.stats.damageDealt += actualDamage;
    this.recordPracticeDamage(
      attacker,
      defender,
      this.mode === 'practice' ? finalDamage : actualDamage
    );
    if (attacker.animState !== 'NORMAL_ATTACK') {
      attacker.stats.abilitiesLanded += 1;
    }

    // 4. Special Case: Boxer's KNOCKOUT Cinematic Sequence!
    if (attacker.animState === 'SPECIAL' && attacker.fighterClass === 'boxer') {
      if (defender.animState === 'BLOCK') {
        this.permanentlyBreakShield(defender, attacker.facing, impactX, impactY);
        if (this.mode === 'practice' && defender.slot === 'p2') {
          this.practiceDummyShieldTimer = 2.5;
        }
      }
      defender.brokenSkull = true;
      this.beginKnockoutCinematic(attacker, defender, impactX, impactY);
      return;
    }

    defender.hitFlashTimer = 0.11;
    defender.vx = attacker.facing * knockbackX;
    if (knockbackY > 0) {
      defender.vy = knockbackY;
      defender.y = Math.max(defender.y, 4);
    }

    if (attacker.fighterClass === 'sky_assassin' && (attacker.y > 15 || attacker.skyDiveStartY > 0)) {
      attacker.vy = 1380;
      attacker.y = Math.max(attacker.y, 15);
      attacker.animState = 'JUMP';
      attacker.stateTime = 0;
      attacker.skyDiveStartY = 0;
      this.spawnShockwave(attacker.x, attacker.y + 42, 16, 210, '#9333EA', 'radial', 5);
      this.spawnCallout(attacker.x, attacker.y + 120, 'SKY BOUNCE!', '#C084FC', 1.1);
      audioEngine.playWhoosh(0.9);
    }

    // Apply stun if applicable (0.5s for Quick Punch, 1s for Boxer Barrage, 2s for Karate Kick)
    // If already stunned by a non-quick-punch source, preserve that stun cooldown.
    if (stunDuration > 0 && defender.hp > 0) {
      const isQuickPunch = attacker.animState === 'NORMAL_ATTACK';
      const hasNonQuickStun =
        defender.animState === 'STUNNED' &&
        defender.stunTimer > 0 &&
        !defender.stunFromQuickPunch;

      if (hasNonQuickStun && isQuickPunch) {
        if (defender.stunTimer < stunDuration) {
          defender.stunTimer = stunDuration;
          defender.stateDuration = Math.max(defender.stateDuration, stunDuration);
          defender.stunFromQuickPunch = true;
        }
      } else {
        defender.animState = 'STUNNED';
        defender.stunTimer = Math.max(defender.stunTimer, stunDuration);
        defender.stateTime = 0;
        defender.stateDuration = Math.max(defender.stateDuration, defender.stunTimer);
        defender.stunFromQuickPunch = isQuickPunch;
      }

      if (isQuickPunch) {
        if (isFourthQuickPunch) {
          this.spawnCallout(defender.x, 168, '4TH HIT! +4 THROW!', '#F59E0B', 1.25);
          this.spawnShockwave(impactX, impactY, 14, 130, '#F59E0B', 'vertical', 4.5);
        } else if (!hasNonQuickStun) {
          this.spawnCallout(defender.x, 162, 'STUN 0.5s', '#FACC15', 0.92);
        }
      } else {
        const stunLabel = Number.isInteger(stunDuration)
          ? `${stunDuration.toFixed(0)}s`
          : `${stunDuration.toFixed(1)}s`;
        this.spawnCallout(defender.x, 165, `STUNNED ${stunLabel}!`, '#FACC15', 1.25);
        this.pushToast(`Opponent Stunned (${stunLabel})`, '#FACC15');
        audioEngine.playStun();
      }
    } else if (defender.animState !== 'STUNNED') {
      defender.animState = 'HIT';
      defender.stateTime = 0;
      defender.stateDuration = isHeavy ? 0.34 : 0.24;
    }

    // Impact VFX & Sounds
    this.hitstopTimer = isHeavy ? 0.065 : 0.035;
    this.triggerShake(isHeavy ? 9.5 : 4);

    const flashColor =
      attacker.enragedTimer > 0
        ? '#EF4444'
        : attacker.animState === 'ABILITY_3_EXECUTE'
        ? '#38BDF8'
        : '#FBBF24';

    this.spawnFlash(impactX, impactY, isHeavy ? 54 : 34, flashColor, isHeavy ? 10 : 7);
    this.spawnSparks(impactX, impactY, attacker.facing, isHeavy ? 14 : 8, flashColor);

    if (isKick) {
      this.slashes.push({
        x: attacker.x + attacker.facing * 26,
        y: impactY,
        facing: attacker.facing,
        radius: 72,
        startAngle: -0.95,
        endAngle: 0.72,
        life: 0.22,
        maxLife: 0.22,
        color: attacker.enragedTimer > 0 ? '#EF4444' : '#34D399',
        lineWidth: 13,
      });
      audioEngine.playKick();
    } else if (isSlice) {
      this.slashes.push({
        x: attacker.x + attacker.facing * 28,
        y: impactY + 6,
        facing: attacker.facing,
        radius: 68,
        startAngle: -1.15,
        endAngle: 0.85,
        life: 0.24,
        maxLife: 0.24,
        color: '#38BDF8',
        lineWidth: 11,
      });
      audioEngine.playKnifeSlice();
    } else if (attacker.animState === 'ABILITY_2' && attacker.fighterClass === 'boxer') {
      audioEngine.playBarrageHit(attacker.hitsDeliveredInMove);
    } else if (isHeavy) {
      audioEngine.playHeavyPunch();
    } else {
      audioEngine.playNormalPunch();
    }

    if (isHeavy) {
      this.spawnShockwave(impactX, impactY, 12, 76, flashColor, 'vertical', 3.5);
    }

    this.spawnCallout(defender.x, 136, `-${actualDamage}`, '#F8FAFC', isHeavy ? 1.15 : 0.95);
  }

  private triggerSuccessfulCounter(
    counterer: FighterState,
    attacker: FighterState,
    impactX: number,
    impactY: number
  ): void {
    counterer.counterTimingWindow = 0;
    counterer.invulnTimer = 0.75;
    counterer.facing = attacker.x >= counterer.x ? 1 : -1;
    counterer.animState = 'ABILITY_3_EXECUTE';
    counterer.stateTime = 0;
    counterer.stateDuration = counterer.fighterClass === 'boxer' ? 0.78 : 0.44;
    counterer.hitsDeliveredInMove = 0;
    counterer.vx = counterer.facing * 220;
    counterer.stats.countersSucceeded += 1;

    // Interrupt attacker into brief vulnerability
    attacker.animState = 'HIT';
    attacker.stateTime = 0;
    attacker.stateDuration = 0.5;
    attacker.vx = 0;

    this.hitstopTimer = 0.09;
    this.triggerShake(10);
    this.spawnFlash(impactX, impactY, 64, '#38BDF8', 11);
    this.spawnShockwave(counterer.x, 78, 16, 120, '#38BDF8', 'radial', 4);
    this.spawnCallout(counterer.x, 164, 'COUNTER SUCCESS!', '#38BDF8', 1.3);
    this.pushToast(
      `${CLASS_DEFINITIONS[counterer.fighterClass].abilities[3].name.toUpperCase()} COUNTERED!`,
      '#38BDF8'
    );
    audioEngine.playCounterSuccess();
  }

  private beginKnockoutCinematic(
    attacker: FighterState,
    victim: FighterState,
    impactX: number,
    impactY: number
  ): void {
    const dir = attacker.facing;
    const outX = dir === 1 ? ARENA_RIGHT_BOUND + 210 : ARENA_LEFT_BOUND - 210;
    const returnX = clamp(
      STAGE_WIDTH / 2 + dir * 120,
      ARENA_LEFT_BOUND + 80,
      ARENA_RIGHT_BOUND - 80
    );

    this.hitstopTimer = 0.16;
    this.triggerShake(20);
    this.camera.cinematicDim = 0.95;

    // Visible 2D air-distortion shockwave rings
    this.spawnFlash(impactX, impactY, 108, '#F59E0B', 14);
    this.spawnShockwave(impactX, impactY, 16, 195, '#FEF08A', 'vertical', 6);
    this.spawnShockwave(impactX, impactY, 22, 235, '#EF4444', 'radial', 4.5);
    this.spawnSparks(impactX, impactY, dir, 28, '#FBBF24');
    audioEngine.playKnockoutShockwave();

    attacker.knockoutCinematic = {
      active: true,
      role: 'attacker',
      phase: 'HOOK_LAUNCH',
      timer: 0,
      originX: attacker.x,
      outX,
      returnX,
      spinAngle: 0,
    };

    victim.animState = 'HIT';
    victim.stateTime = 0;
    victim.stateDuration = 3.0;
    victim.knockoutCinematic = {
      active: true,
      role: 'victim',
      phase: 'HOOK_LAUNCH',
      timer: 0,
      originX: victim.x,
      outX,
      returnX,
      spinAngle: 0,
    };
  }

  private stepKnockoutCinematic(dt: number): void {
    const attacker =
      this.fighters.find((f) => f.knockoutCinematic.active && f.knockoutCinematic.role === 'attacker') ||
      this.p1;
    const victim =
      this.fighters.find((f) => f.knockoutCinematic.active && f.knockoutCinematic.role === 'victim') ||
      this.p2;
    const cin = attacker.knockoutCinematic;
    const vCin = victim.knockoutCinematic;

    cin.timer += dt;
    vCin.timer += dt;
    this.camera.cinematicDim = Math.max(this.camera.cinematicDim, 0.55);

    const dir = attacker.facing;

    if (cin.phase === 'HOOK_LAUNCH') {
      // Phase 1: Opponent gets launched outside the arena!
      const t = clamp(cin.timer / 0.52, 0, 1);
      victim.x = cin.originX + (cin.outX - cin.originX) * t;
      victim.y = Math.sin(t * Math.PI * 0.7) * 195;
      vCin.spinAngle += dir * 13 * dt;

      if (Math.random() < dt * 40) {
        this.particles.push({
          x: victim.x,
          y: victim.y + 54,
          vx: (Math.random() - 0.5) * 40,
          vy: 20,
          size: 9 + Math.random() * 6,
          life: 0.4,
          maxLife: 0.4,
          color: 'rgba(226, 232, 240, 0.5)',
          gravity: -20,
          kind: 'smoke',
        });
      }

      if (t >= 1) {
        cin.phase = 'OUTSIDE_RING';
        vCin.phase = 'OUTSIDE_RING';
        cin.timer = 0;
        vCin.timer = 0;
      }
    } else if (cin.phase === 'OUTSIDE_RING') {
      // Phase 2: Boxer dashes to the ropes to follow up!
      const t = clamp(cin.timer / 0.34, 0, 1);
      const interceptX = clamp(
        cin.outX - dir * 135,
        ARENA_LEFT_BOUND + 20,
        ARENA_RIGHT_BOUND - 20
      );
      attacker.x = attacker.x + (interceptX - attacker.x) * Math.min(1, dt * 11);
      attacker.animState = 'WALK_FORWARD';

      if (t >= 1) {
        cin.phase = 'UPPERCUT_INTERCEPT';
        vCin.phase = 'UPPERCUT_INTERCEPT';
        cin.timer = 0;
        vCin.timer = 0;
        attacker.animState = 'SPECIAL';
        attacker.stateTime = 0;
        attacker.stateDuration = 0.55;
        this.triggerShake(16);
        this.spawnFlash(victim.x, 125, 88, '#EF4444', 12);
        this.spawnShockwave(victim.x, 125, 16, 165, '#F59E0B', 'vertical', 5);
        this.spawnCallout(attacker.x, 165, 'RISING UPPERCUT!', '#FBBF24', 1.25);
        audioEngine.playHeavyPunch();
      }
    } else if (cin.phase === 'UPPERCUT_INTERCEPT') {
      // Phase 3: Boxer uppercuts opponent high back toward the fighting ring
      const t = clamp(cin.timer / 0.58, 0, 1);
      attacker.stateTime += dt;
      victim.x = cin.outX + (cin.returnX - cin.outX) * t;
      victim.y = 140 + Math.sin(t * Math.PI) * 320;
      vCin.spinAngle += -dir * 16 * dt;

      if (t >= 1) {
        cin.phase = 'RETURN_DROP';
        vCin.phase = 'RETURN_DROP';
        cin.timer = 0;
        vCin.timer = 0;
      }
    } else if (cin.phase === 'RETURN_DROP') {
      const t = clamp(cin.timer / 0.28, 0, 1);
      victim.x = cin.returnX;
      victim.y = 140 * (1 - t * t);
      vCin.spinAngle += -dir * 12 * dt;

      if (t >= 1) {
        victim.y = 0;
        vCin.spinAngle = 0;
        cin.phase = 'RING_LANDING';
        vCin.phase = 'RING_LANDING';
        cin.timer = 0;
        vCin.timer = 0;
        this.triggerShake(18);
        this.spawnShockwave(victim.x, 0, 18, 175, '#E2E8F0', 'ground', 5.5);
        this.spawnDust(victim.x, 0, 18);
        this.spawnCallout(victim.x, 160, 'KNOCKOUT! -80 · SKULL BROKEN', '#EF4444', 1.3);
        if (victim.hp > 0) {
          if (attacker.slot === 'p1') {
            this.pushToast('Knockout! Inflicted Broken Skull (25% ability stun)!', '#EF4444');
          } else if (victim.slot === 'p1') {
            this.pushToast('Skull Broken! Abilities have 25% chance to stun 1s!', '#EF4444');
          }
        }
        audioEngine.playKnockoutCrash();
      }
    } else if (cin.phase === 'RING_LANDING') {
      const t = clamp(cin.timer / 0.42, 0, 1);
      victim.y = Math.sin(t * Math.PI) * 48;
      if (t >= 1) {
        victim.y = 0;
        cin.active = false;
        vCin.active = false;
        attacker.animState = 'IDLE';
        attacker.stateTime = 0;
        const koEnd = !this.demoMode && (this.mode === 'versus' || this.mode === 'local') && victim.hp <= 0;
        victim.animState = koEnd ? 'DEFEAT' : 'STUNNED';
        victim.stunTimer = koEnd ? 0 : 0.9;
        victim.stunFromQuickPunch = false;
        victim.stateTime = 0;
        victim.stateDuration = koEnd ? 2.5 : 0.9;

        if (koEnd) {
          this.beginKoFinisherReplay(1.95);
        }
      }
    }

    this.recordTrails(attacker, dt);
    this.recordTrails(victim, dt);
    this.fadeTrails(attacker, dt);
    this.fadeTrails(victim, dt);
  }

  private applyGrappleDamage(
    attacker: FighterState,
    victim: FighterState,
    rawDamage: number,
    allowLethal: boolean
  ): number {
    const cap = allowLethal ? victim.hp : Math.max(0, victim.hp - 1);
    const dealt = Math.min(cap, rawDamage);
    if (dealt > 0) {
      victim.hp = Math.max(0, victim.hp - dealt);
      attacker.stats.damageDealt += dealt;
    }
    this.recordPracticeDamage(
      attacker,
      victim,
      this.mode === 'practice' ? rawDamage : dealt
    );
    victim.hitFlashTimer = 0.1;
    return this.mode === 'practice' ? rawDamage : dealt;
  }

  private beginObliterationRam(attacker: FighterState, nearestOpp: FighterState): void {
    const dir: 1 | -1 = nearestOpp.x >= attacker.x ? 1 : -1;
    attacker.facing = dir;
    attacker.vx = 0;
    attacker.vy = 0;
    attacker.invulnTimer = 4.6;
    attacker.animState = 'SPECIAL';
    attacker.stateTime = 0;
    attacker.stateDuration = 4.2;
    this.camera.cinematicDim = 0.78;
    attacker.grappleCinematic = {
      active: true,
      kind: 'OBLITERATION_RAM',
      role: 'attacker',
      phase: 'OR_REWIND',
      timer: 0,
      phaseDuration: 0.52,
      originX: attacker.x,
      targetX: clamp(attacker.x - dir * 75, ARENA_LEFT_BOUND + 20, ARENA_RIGHT_BOUND - 20),
      dir,
      spinAngle: 0,
      subHits: 0,
    };
    this.spawnFlash(attacker.x, attacker.y + 72, 54, '#2563EB', 10);
    this.spawnShockwave(attacker.x, attacker.y + 12, 16, 150, '#38BDF8', 'ground', 4.5);
    this.spawnCallout(attacker.x, attacker.y + 168, 'OBLITERATION RAM!', '#60A5FA', 1.35);
    if (attacker.slot === 'p1') this.pushToast('OBLITERATION RAM!', '#2563EB');
    audioEngine.playWhoosh(0.7);
  }

  private beginWrestlerGrapple(
    attacker: FighterState,
    victim: FighterState,
    kind:
      | 'SKYDIVE'
      | 'HEADLOCK'
      | 'HOLD_OFF'
      | 'EXECUTION'
      | 'NECK_HOLD'
      | 'HAND_BREAK'
      | 'SINISTER_JUDGEMENT'
      | 'HUMAN_TREADMILL'
  ): void {
    const dir: 1 | -1 = victim.x >= attacker.x ? 1 : -1;
    attacker.facing = dir;
    victim.facing = (-dir) as 1 | -1;
    attacker.vx = 0;
    attacker.vy = 0;
    victim.vx = 0;
    victim.vy = 0;
    victim.flooredTimer = 0;
    victim.stunTimer = 0;
    victim.stunFromQuickPunch = false;

    let initialPhase = 'GRAB';
    let initialDur = 0.22;
    let targetX = victim.x;

    if (kind === 'SKYDIVE') {
      initialPhase = 'GRAB';
      initialDur = 0.22;
      attacker.animState = 'ABILITY_1';
    } else if (kind === 'HEADLOCK') {
      initialPhase = 'HEADLOCK_HOLD';
      initialDur = 3.0;
      targetX = dir === 1 ? ARENA_RIGHT_BOUND - 45 : ARENA_LEFT_BOUND + 45;
      attacker.animState = 'ABILITY_2';
      this.spawnCallout(victim.x, 165, 'HYPNOTISING HEADLOCK!', '#60A5FA', 1.15);
    } else if (kind === 'HOLD_OFF') {
      initialPhase = 'HEAD_HOLD';
      initialDur = 2.0;
      targetX = dir === 1 ? ARENA_RIGHT_BOUND + 190 : ARENA_LEFT_BOUND - 190;
      attacker.animState = 'ABILITY_3_EXECUTE';
      this.spawnCallout(victim.x, 165, 'HOLD OFF!', '#60A5FA', 1.15);
    } else if (kind === 'NECK_HOLD') {
      initialPhase = 'NECK_GRAB';
      initialDur = 0.26;
      attacker.animState = 'ABILITY_1';
    } else if (kind === 'HAND_BREAK') {
      initialPhase = 'HAND_GRAB';
      initialDur = 0.24;
      targetX = clamp(victim.x + dir * 210, ARENA_LEFT_BOUND + 20, ARENA_RIGHT_BOUND - 20);
      attacker.animState = 'ABILITY_2';
    } else if (kind === 'SINISTER_JUDGEMENT') {
      initialPhase = 'SJ_UPPERCUT';
      initialDur = 0.34;
      targetX = dir === 1 ? ARENA_RIGHT_BOUND - 75 : ARENA_LEFT_BOUND + 75;
      attacker.animState = 'SPECIAL';
      attacker.invulnTimer = 4.2;
      this.camera.cinematicDim = 0.78;
    } else if (kind === 'HUMAN_TREADMILL') {
      initialPhase = 'TM_PUNCHES';
      initialDur = 0.56;
      targetX = dir === 1 ? ARENA_RIGHT_BOUND - 55 : ARENA_LEFT_BOUND + 55;
      attacker.animState = 'ABILITY_3_EXECUTE';
      attacker.invulnTimer = 5.2;
      this.spawnCallout(victim.x, 165, 'HUMAN TREADMILL!', '#60A5FA', 1.25);
    } else {
      initialPhase = 'GROUND_PUNCHES';
      initialDur = 0.95;
      targetX = dir === 1 ? ARENA_RIGHT_BOUND - 60 : ARENA_LEFT_BOUND + 60;
      attacker.animState = 'SPECIAL';
      attacker.stats.abilitiesLanded += 1;
      this.camera.cinematicDim = 0.72;
    }

    victim.animState = 'STUNNED';
    victim.stateTime = 0;
    victim.stateDuration = 6.0;

    attacker.grappleCinematic = {
      active: true,
      kind,
      role: 'attacker',
      phase: initialPhase,
      timer: 0,
      phaseDuration: initialDur,
      originX: attacker.x,
      targetX,
      dir,
      spinAngle: 0,
      subHits: 0,
    };
    victim.grappleCinematic = {
      active: true,
      kind,
      role: 'victim',
      phase: initialPhase,
      timer: 0,
      phaseDuration: initialDur,
      originX: victim.x,
      targetX,
      dir,
      spinAngle: 0,
      subHits: 0,
    };

    this.spawnFlash(victim.x, victim.y + 72, 40, '#3B82F6', 8);
    audioEngine.playNormalPunch();
  }

  private endWrestlerGrapple(
    attacker: FighterState,
    victim: FighterState | null,
    stunSeconds: number,
    floorOpponent: boolean
  ): void {
    attacker.grappleCinematic.active = false;
    attacker.y = 0;
    attacker.vy = 0;
    attacker.vx = 0;
    attacker.animState = 'IDLE';
    attacker.stateTime = 0;
    attacker.stateDuration = 0;

    if (!victim) return;

    victim.grappleCinematic.active = false;
    victim.grappleCinematic.spinAngle = 0;
    victim.y = 0;
    victim.vy = 0;
    victim.vx = 0;

    if (!this.demoMode && (this.mode === 'versus' || this.mode === 'local') && victim.hp <= 0) {
      victim.animState = 'DEFEAT';
      victim.stateTime = 0;
      victim.stateDuration = 2.4;
      this.recordReplayFrame();
      this.beginKoFinisherReplay(2.2);
      return;
    }

    if (victim.hp <= 0) {
      victim.animState = 'DEFEAT';
      victim.stateTime = 0;
      victim.stateDuration = 999;
      return;
    }

    if (stunSeconds > 0) {
      victim.animState = 'STUNNED';
      victim.stunTimer = stunSeconds;
      victim.stunFromQuickPunch = false;
      victim.flooredTimer = floorOpponent ? stunSeconds : 0;
      victim.stateTime = 0;
      victim.stateDuration = stunSeconds;
    } else {
      victim.animState = 'IDLE';
      victim.stateTime = 0;
    }
  }

  private stepWrestlerGrapple(dt: number): void {
    const attacker =
      this.fighters.find((f) => f.grappleCinematic.active && f.grappleCinematic.role === 'attacker') ||
      this.p1;
    const cin = attacker.grappleCinematic;
    const foundVictim =
      this.fighters.find((f) => f.grappleCinematic.active && f.grappleCinematic.role === 'victim') ??
      null;
    const victim: FighterState | null =
      foundVictim ?? (cin.kind === 'OBLITERATION_RAM' ? null : this.p2);
    const vCin = victim ? victim.grappleCinematic : null;

    cin.timer += dt;
    if (vCin) vCin.timer += dt;
    const dir = cin.dir;
    const t = cin.phaseDuration > 0 ? clamp(cin.timer / cin.phaseDuration, 0, 1) : 1;

    if (cin.kind === 'OBLITERATION_RAM') {
      if (cin.phase === 'OR_REWIND') {
        this.camera.cinematicDim = Math.max(this.camera.cinematicDim, 0.72);
        attacker.x = lerp(cin.originX, cin.targetX, easeOutCubic(t));
        if (Math.random() < dt * 32) {
          this.particles.push({
            x: attacker.x + (Math.random() - 0.5) * 40,
            y: 16 + Math.random() * 95,
            vx: dir * (120 + Math.random() * 140),
            vy: (Math.random() - 0.5) * 40,
            size: 3,
            life: 0.25,
            maxLife: 0.25,
            color: Math.random() > 0.4 ? '#3B82F6' : '#020617',
            gravity: 0,
            kind: 'spark',
          });
        }
        if (t >= 1) {
          cin.phase = 'OR_RAM_CHARGE';
          cin.timer = 0;
          cin.phaseDuration = 0.52;
          cin.originX = attacker.x;
          cin.targetX = dir === 1 ? ARENA_RIGHT_BOUND - 18 : ARENA_LEFT_BOUND + 18;
          cin.subHits = 0;
          this.triggerShake(12);
          this.spawnShockwave(attacker.x, 72, 16, 165, '#38BDF8', 'vertical', 5);
          this.spawnDust(attacker.x, 0, 12);
          audioEngine.playDodge();
        }
      } else if (cin.phase === 'OR_RAM_CHARGE') {
        this.camera.cinematicDim = Math.max(this.camera.cinematicDim, 0.75);
        // 6x speed surge (~2070 px/s) across the arena!
        attacker.x = clamp(attacker.x + dir * 2070 * dt, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        attacker.vx = dir * 2070;

        // First person in their way gets hit and sent across the arena!
        const hitOpp = this.fighters.find(
          (other) =>
            other !== attacker &&
            other.teamId !== attacker.teamId &&
            other.hp > 0 &&
            other.animState !== 'DEFEAT' &&
            other.invulnTimer <= 0 &&
            Math.abs(other.x - attacker.x) <= 78 &&
            other.y <= 155
        );

        if (hitOpp) {
          attacker.stats.abilitiesLanded += 1;
          if (hitOpp.animState === 'BLOCK') {
            this.permanentlyBreakShield(hitOpp, dir, hitOpp.x, hitOpp.y + 84);
            if (this.mode === 'practice' && hitOpp.slot === 'p2') {
              this.practiceDummyShieldTimer = 2.5;
            }
          }
          hitOpp.facing = (-dir) as 1 | -1;
          hitOpp.animState = 'STUNNED';
          hitOpp.stateTime = 0;
          hitOpp.stateDuration = 5.0;
          hitOpp.vx = 0;
          hitOpp.vy = 0;
          this.applyGrappleDamage(attacker, hitOpp, 35, false);
          this.triggerShake(18);
          this.spawnFlash(hitOpp.x, 82, 84, '#38BDF8', 12);
          this.spawnShockwave(hitOpp.x, 82, 16, 180, '#2563EB', 'vertical', 5.5);
          this.spawnSparks(hitOpp.x, 82, dir, 22, '#60A5FA');
          this.spawnCallout(hitOpp.x, 162, 'RAMMED! -35', '#60A5FA', 1.3);
          audioEngine.playKnockoutCrash();

          const acrossX = dir === 1 ? ARENA_RIGHT_BOUND - 50 : ARENA_LEFT_BOUND + 50;
          cin.phase = 'OR_SEND_ACROSS';
          cin.timer = 0;
          cin.phaseDuration = 0.44;
          cin.originX = hitOpp.x;
          cin.targetX = acrossX;
          cin.subHits = 0;
          hitOpp.grappleCinematic = {
            active: true,
            kind: 'OBLITERATION_RAM',
            role: 'victim',
            phase: 'OR_SEND_ACROSS',
            timer: 0,
            phaseDuration: 0.44,
            originX: hitOpp.x,
            targetX: acrossX,
            dir,
            spinAngle: 0,
            subHits: 0,
          };
        } else if (
          t >= 1 ||
          (dir === 1 && attacker.x >= ARENA_RIGHT_BOUND - 2) ||
          (dir === -1 && attacker.x <= ARENA_LEFT_BOUND + 2)
        ) {
          if (attacker.slot === 'p1') this.pushToast('Obliteration Ram missed!', '#94A3B8');
          this.spawnCallout(attacker.x, 150, 'RAM MISSED', '#94A3B8', 1.0);
          this.endWrestlerGrapple(attacker, null, 0, false);
          return;
        }
      } else if (victim && vCin) {
        this.camera.cinematicDim = Math.max(this.camera.cinematicDim, 0.72);
        if (cin.phase === 'OR_SEND_ACROSS') {
          attacker.vx = 0;
          victim.x = lerp(cin.originX, cin.targetX, easeOutCubic(t));
          victim.y = Math.sin(t * Math.PI) * 145;
          vCin.spinAngle += dir * 14 * dt;
          if (t >= 1) {
            victim.y = 0;
            vCin.spinAngle = -0.35;
            this.triggerShake(12);
            this.spawnShockwave(victim.x, 4, 14, 150, '#2563EB', 'ground', 4.5);
            this.spawnDust(victim.x, 0, 12);
            audioEngine.playHeavyPunch();

            cin.phase = 'OR_RUN_UP';
            vCin.phase = 'OR_RUN_UP';
            cin.timer = 0;
            vCin.timer = 0;
            cin.phaseDuration = 0.34;
            vCin.phaseDuration = 0.34;
            cin.originX = attacker.x;
            cin.subHits = 0;
            audioEngine.playWhoosh(0.8);
          }
        } else if (cin.phase === 'OR_RUN_UP') {
          const meetX = clamp(victim.x - dir * 42, ARENA_LEFT_BOUND + 15, ARENA_RIGHT_BOUND - 15);
          attacker.x = lerp(cin.originX, meetX, easeOutCubic(t));
          if (t >= 1) {
            this.applyGrappleDamage(attacker, victim, 20, false);
            this.triggerShake(15);
            this.spawnFlash(victim.x, 96, 76, '#38BDF8', 11);
            this.spawnShockwave(victim.x, 72, 16, 190, '#60A5FA', 'vertical', 5);
            this.spawnCallout(victim.x, 162, 'TO THE MOON!', '#93C5FD', 1.3);
            audioEngine.playKnockoutShockwave();

            cin.phase = 'OR_MOON_LAUNCH';
            vCin.phase = 'OR_MOON_LAUNCH';
            cin.timer = 0;
            vCin.timer = 0;
            cin.phaseDuration = 0.86;
            vCin.phaseDuration = 0.86;
            cin.subHits = 0;
          }
        } else if (cin.phase === 'OR_MOON_LAUNCH') {
          // Both rocket straight up into outer space in front of the Full Moon (y = 1360)
          const rise = easeOutCubic(t);
          victim.y = lerp(0, 1360, rise);
          attacker.x = clamp(victim.x - dir * 32, ARENA_LEFT_BOUND + 15, ARENA_RIGHT_BOUND - 15);
          attacker.y = lerp(0, 1435, rise);
          vCin.spinAngle += dir * 13 * dt;

          if (cin.subHits === 0 && victim.y >= 425) {
            cin.subHits = 1;
            this.triggerShake(14);
            this.spawnShockwave(victim.x, 430, 18, 220, '#E2E8F0', 'ground', 5.5);
            this.spawnFlash(victim.x, 440, 82, '#F8FAFC', 11);
            audioEngine.playKnockoutCrash();
          }
          if (cin.subHits === 1 && victim.y >= 1220) {
            cin.subHits = 2;
            this.applyGrappleDamage(attacker, victim, 25, false);
            this.triggerShake(14);
            this.spawnFlash(victim.x, victim.y + 40, 88, '#93C5FD', 12);
            this.spawnShockwave(victim.x, victim.y + 40, 16, 185, '#38BDF8', 'radial', 5);
            this.spawnCallout(victim.x, victim.y + 110, 'LUNAR AXE KICK!', '#BAE6FD', 1.35);
            audioEngine.playHeavyPunch();
          }

          if (t >= 1) {
            cin.phase = 'OR_MOON_AXE_KICK';
            vCin.phase = 'OR_MOON_AXE_KICK';
            cin.timer = 0;
            vCin.timer = 0;
            cin.phaseDuration = 0.52;
            vCin.phaseDuration = 0.52;
            cin.subHits = 0;
            audioEngine.playWhoosh(0.55);
          }
        } else {
          // OR_MOON_AXE_KICK: Axe kick victim down from the moon into the boxing arena while camera zooms out!
          const fall = t * t;
          victim.y = lerp(1360, 0, fall);
          attacker.x = clamp(victim.x - dir * 36, ARENA_LEFT_BOUND + 15, ARENA_RIGHT_BOUND - 15);
          attacker.y = lerp(1435, 0, fall);
          vCin.spinAngle = -Math.PI / 2;

          if (cin.subHits === 0 && victim.y <= 430) {
            cin.subHits = 1;
            this.spawnShockwave(victim.x, 430, 14, 175, '#BAE6FD', 'ground', 5);
            this.spawnDust(victim.x, 430, 10);
          }

          if (t >= 1) {
            attacker.y = 0;
            victim.y = 0;
            this.applyGrappleDamage(attacker, victim, 50, true);
            this.triggerShake(24);
            this.spawnShockwave(victim.x, 4, 22, 260, '#2563EB', 'ground', 7);
            this.spawnShockwave(victim.x, 14, 18, 195, '#38BDF8', 'vertical', 5.5);
            this.spawnFlash(victim.x, 28, 108, '#93C5FD', 14);
            this.spawnSparks(victim.x, 26, dir, 26, '#60A5FA');
            this.spawnDust(victim.x, 0, 26);
            this.spawnCallout(victim.x, 168, 'OBLITERATION RAM! -130', '#38BDF8', 1.4);
            audioEngine.playKnockoutCrash();
            this.endWrestlerGrapple(attacker, victim, 2.0, true);
          }
        }
      }

      this.recordTrails(attacker, dt);
      this.fadeTrails(attacker, dt);
      if (victim) {
        this.recordTrails(victim, dt);
        this.fadeTrails(victim, dt);
      }
      return;
    }

    if (!victim || !vCin) {
      this.endWrestlerGrapple(attacker, null, 0, false);
      return;
    }

    if (cin.kind === 'HUMAN_TREADMILL') {
      if (cin.phase === 'TM_PUNCHES') {
        attacker.x = clamp(cin.originX + dir * 20 * t, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.x = clamp(attacker.x + dir * 38, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        const punchIdx = t >= 0.55 ? 2 : 1;
        if (cin.subHits < punchIdx && t >= 0.18) {
          cin.subHits += 1;
          this.applyGrappleDamage(attacker, victim, 6, false);
          this.triggerShake(7);
          this.spawnFlash(victim.x, 86, 44, '#3B82F6', 8);
          this.spawnSparks(victim.x, 86, dir, 9, '#60A5FA');
          audioEngine.playBarrageHit(cin.subHits);
        }
        if (t >= 1) {
          cin.phase = 'TM_UPPERCUT';
          vCin.phase = 'TM_UPPERCUT';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.34;
          vCin.phaseDuration = 0.34;
          cin.subHits = 0;
          audioEngine.playWhoosh(0.85);
        }
      } else if (cin.phase === 'TM_UPPERCUT') {
        victim.x = clamp(attacker.x + dir * 40, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = lerp(0, 118, easeOutCubic(t));
        vCin.spinAngle = lerp(0, -0.45, t);
        if (cin.subHits === 0 && t >= 0.38) {
          cin.subHits = 1;
          this.applyGrappleDamage(attacker, victim, 8, false);
          this.triggerShake(10);
          this.spawnFlash(victim.x, victim.y + 62, 54, '#60A5FA', 9);
          this.spawnShockwave(victim.x, victim.y + 62, 12, 115, '#2563EB', 'vertical', 4);
          audioEngine.playHeavyPunch();
        }
        if (t >= 1) {
          cin.phase = 'TM_AXE_KICK';
          vCin.phase = 'TM_AXE_KICK';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.36;
          vCin.phaseDuration = 0.36;
          cin.subHits = 0;
          audioEngine.playWhoosh(0.75);
        }
      } else if (cin.phase === 'TM_AXE_KICK') {
        attacker.y = Math.sin(t * Math.PI) * 82;
        victim.x = clamp(attacker.x + dir * 42, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = 118 * (1 - t * t);
        vCin.spinAngle = lerp(-0.45, -Math.PI / 2, t);
        if (t >= 1) {
          attacker.y = 0;
          victim.y = 0;
          this.applyGrappleDamage(attacker, victim, 8, false);
          this.triggerShake(14);
          this.spawnShockwave(victim.x, 4, 16, 165, '#2563EB', 'ground', 5);
          this.spawnFlash(victim.x, 22, 62, '#60A5FA', 10);
          this.spawnDust(victim.x, 0, 14);
          audioEngine.playKnockoutCrash();

          cin.phase = 'TM_TREADMILL_RUN';
          vCin.phase = 'TM_TREADMILL_RUN';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 3.0;
          vCin.phaseDuration = 3.0;
          cin.subHits = 0;
          this.spawnCallout(victim.x, 146, 'TREADMILL RUN (3s)!', '#38BDF8', 1.2);
        }
      } else if (cin.phase === 'TM_TREADMILL_RUN') {
        // Zoomed-in 3s rapid run on the floored enemy!
        attacker.x = clamp(victim.x - dir * 8, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        attacker.y = 18 + Math.abs(Math.sin(cin.timer * 32)) * 10;
        victim.y = 0;
        vCin.spinAngle = -Math.PI / 2;

        if (Math.random() < dt * 42) {
          this.particles.push({
            x: victim.x + (Math.random() - 0.5) * 32,
            y: 10 + Math.random() * 14,
            vx: -dir * (180 + Math.random() * 210),
            vy: 45 + Math.random() * 95,
            size: 2.5 + Math.random() * 2.5,
            life: 0.28,
            maxLife: 0.28,
            color: Math.random() > 0.4 ? '#3B82F6' : '#020617',
            gravity: 340,
            kind: 'spark',
          });
        }

        const stepIdx = Math.min(6, Math.floor(t * 6) + 1);
        if (cin.subHits < stepIdx) {
          cin.subHits += 1;
          this.applyGrappleDamage(attacker, victim, 2, false);
          this.triggerShake(6);
          this.spawnFlash(victim.x, 18, 36, '#38BDF8', 6);
          audioEngine.playBarrageHit((cin.subHits % 3) + 1);
        }

        if (t >= 1) {
          attacker.y = 0;
          cin.phase = 'TM_THROW_BOOST';
          vCin.phase = 'TM_THROW_BOOST';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.44;
          vCin.phaseDuration = 0.44;
          cin.originX = victim.x;
          cin.subHits = 0;
          audioEngine.playWhoosh(0.7);
        }
      } else {
        // TM_THROW_BOOST: throw across arena, 2s stun, and 3x speed boost!
        victim.x = lerp(cin.originX, cin.targetX, t);
        victim.y = Math.sin(t * Math.PI) * 180;
        vCin.spinAngle += dir * 13 * dt;
        if (t >= 1) {
          const dealt = this.applyGrappleDamage(attacker, victim, 2, true);
          attacker.treadmillSpeedTimer = 6.0;
          this.triggerShake(16);
          this.spawnShockwave(victim.x, 4, 18, 175, '#2563EB', 'ground', 5.5);
          this.spawnShockwave(attacker.x, 12, 14, 145, '#38BDF8', 'ground', 4.5);
          this.spawnFlash(victim.x, 24, 72, '#60A5FA', 11);
          this.spawnDust(victim.x, 0, 16);
          this.spawnCallout(victim.x, 152, `THROWN 2s STUN! -${dealt + 34}`, '#FACC15', 1.25);
          this.spawnCallout(attacker.x, 156, '3x SPEED BOOST!', '#38BDF8', 1.25);
          if (attacker.slot === 'p1') {
            this.pushToast('HUMAN TREADMILL! Enemy Stunned 2s · 3x Speed Boost!', '#38BDF8');
          }
          audioEngine.playKnockoutCrash();
          this.endWrestlerGrapple(attacker, victim, 2.0, true);
        }
      }

      this.recordTrails(attacker, dt);
      this.recordTrails(victim, dt);
      this.fadeTrails(attacker, dt);
      this.fadeTrails(victim, dt);
      return;
    }

    if (cin.kind === 'SKYDIVE') {
      if (cin.phase === 'GRAB') {
        attacker.x = clamp(cin.originX + dir * 24 * t, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.x = clamp(attacker.x + dir * 36, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = lerp(0, 48, t);
        vCin.spinAngle = lerp(0, -0.45, t);
        if (t >= 1) {
          cin.phase = 'SKY_SLAM';
          vCin.phase = 'SKY_SLAM';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.36;
          vCin.phaseDuration = 0.36;
          audioEngine.playWhoosh(0.8);
        }
      } else {
        // SKY_SLAM: slams opponent horizontally flat onto the floor for 20 dmg + 5s stun
        attacker.y = Math.sin(t * Math.PI) * 76;
        victim.x = clamp(attacker.x + dir * 42, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = 48 * (1 - t * t);
        vCin.spinAngle = lerp(-0.45, -Math.PI / 2, t);
        if (t >= 1) {
          const dealt = this.applyGrappleDamage(attacker, victim, 20, true);
          this.triggerShake(14);
          this.spawnShockwave(victim.x, 2, 16, 155, '#3B82F6', 'ground', 5);
          this.spawnFlash(victim.x, 18, 62, '#60A5FA', 10);
          this.spawnDust(victim.x, 0, 16);
          this.spawnCallout(victim.x, 148, `FLOORED 5s! -${dealt}`, '#60A5FA', 1.25);
          if (attacker.slot === 'p1') {
            this.pushToast('Opponent Floored (5s) — [4] Final Execution Ready!', '#3B82F6');
          }
          audioEngine.playKnockoutCrash();
          this.endWrestlerGrapple(attacker, victim, 5.0, true);
        }
      }
    } else if (cin.kind === 'HEADLOCK') {
      if (cin.phase === 'HEADLOCK_HOLD') {
        // Hold opponent in headlock for 3 seconds (stunned), squeezing 3 times (1+1+1 = 3 HP)
        victim.x = clamp(attacker.x + dir * 32, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = 6;
        vCin.spinAngle = -0.35 + Math.sin(cin.timer * 8) * 0.06;
        const expectedSqueezes = Math.min(3, Math.floor(cin.timer / 0.9) + 1);
        if (cin.subHits < expectedSqueezes) {
          cin.subHits += 1;
          this.applyGrappleDamage(attacker, victim, 1, false);
          this.spawnShockwave(victim.x, 82, 10, 68, '#A855F7', 'radial', 3);
          this.spawnSparks(victim.x, 82, dir, 6, '#C084FC');
          audioEngine.playNormalPunch();
        }
        if (t >= 1) {
          cin.phase = 'ARENA_THROW';
          vCin.phase = 'ARENA_THROW';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.48;
          vCin.phaseDuration = 0.48;
          cin.originX = victim.x;
          audioEngine.playWhoosh(0.75);
        }
      } else {
        // ARENA_THROW: hurl across arena for remaining 7 HP (10 total) + 2s stun
        victim.x = lerp(cin.originX, cin.targetX, t);
        victim.y = Math.sin(t * Math.PI) * 165;
        vCin.spinAngle += dir * 11 * dt;
        if (t >= 1) {
          const dealt = this.applyGrappleDamage(attacker, victim, 7, true);
          this.triggerShake(14);
          this.spawnShockwave(victim.x, 2, 18, 165, '#3B82F6', 'ground', 5);
          this.spawnFlash(victim.x, 24, 66, '#60A5FA', 10);
          this.spawnDust(victim.x, 0, 16);
          this.spawnCallout(victim.x, 152, `THROWN 2s STUN! -${dealt}`, '#FACC15', 1.25);
          audioEngine.playKnockoutCrash();
          this.endWrestlerGrapple(attacker, victim, 2.0, true);
        }
      }
    } else if (cin.kind === 'HOLD_OFF') {
      if (cin.phase === 'HEAD_HOLD') {
        // Hold head for 2 seconds
        victim.x = clamp(attacker.x + dir * 34, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = 0;
        vCin.spinAngle = Math.sin(cin.timer * 14) * 0.08;
        if (Math.floor(cin.timer * 2.5) > cin.subHits) {
          cin.subHits += 1;
          this.spawnSparks(victim.x, 108, dir, 5, '#60A5FA');
        }
        if (t >= 1) {
          cin.phase = 'TORNADO_SPIN';
          vCin.phase = 'TORNADO_SPIN';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.85;
          vCin.phaseDuration = 0.85;
          audioEngine.playWhoosh(1.0);
        }
      } else if (cin.phase === 'TORNADO_SPIN') {
        // Spin them round like a tornado!
        const spin = t * Math.PI * 10;
        victim.x = clamp(attacker.x + Math.cos(spin) * 58, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = 32 + Math.abs(Math.sin(spin)) * 22;
        vCin.spinAngle = spin;
        if (Math.floor(t * 6) > cin.subHits - 5) {
          cin.subHits += 1;
          this.spawnShockwave(attacker.x, 60, 16, 115, '#93C5FD', 'ground', 3);
          this.spawnDust(attacker.x, 0, 4);
        }
        if (t >= 1) {
          cin.phase = 'RING_OUT_LAUNCH';
          vCin.phase = 'RING_OUT_LAUNCH';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.44;
          vCin.phaseDuration = 0.44;
          cin.originX = victim.x;
          audioEngine.playWhoosh(0.7);
        }
      } else if (cin.phase === 'RING_OUT_LAUNCH') {
        // Launch off out of the arena
        victim.x = lerp(cin.originX, cin.targetX, t);
        victim.y = lerp(35, 255, easeOutCubic(t));
        vCin.spinAngle += dir * 15 * dt;
        if (t >= 1) {
          cin.phase = 'AIR_GROUNDSLAM';
          vCin.phase = 'AIR_GROUNDSLAM';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.56;
          vCin.phaseDuration = 0.56;
          cin.originX = attacker.x;
          cin.subHits = 0;
        }
      } else {
        // AIR_GROUNDSLAM: while flying in the air, wrestler leaps & groundslams for 25 HP + 2s stun!
        const landX = clamp(
          STAGE_WIDTH / 2 + dir * 70,
          ARENA_LEFT_BOUND + 70,
          ARENA_RIGHT_BOUND - 70
        );
        victim.x = lerp(cin.targetX, landX, t);
        victim.y = 255 * (1 - t * t);
        vCin.spinAngle += -dir * 12 * dt;
        attacker.x = lerp(cin.originX, landX - dir * 32, t);
        attacker.y = Math.sin(t * Math.PI) * 215;

        if (t >= 1) {
          const dealt = this.applyGrappleDamage(attacker, victim, 25, true);
          this.triggerShake(17);
          this.spawnShockwave(landX, 4, 20, 210, '#3B82F6', 'ground', 6);
          this.spawnFlash(landX, 34, 86, '#60A5FA', 12);
          this.spawnDust(landX, 0, 20);
          this.spawnCallout(landX, 165, `GROUNDSLAM! -${dealt}`, '#60A5FA', 1.3);
          audioEngine.playKnockoutCrash();
          this.endWrestlerGrapple(attacker, victim, 2.0, true);
        }
      }
    } else if (cin.kind === 'EXECUTION') {
      // FINAL EXECUTION (100 HP total)
      if (cin.phase === 'GROUND_PUNCHES') {
        // 5 rapid punches on the floored opponent (8 HP x 5 = 40 HP)
        vCin.spinAngle = -Math.PI / 2;
        victim.y = 0;
        const punchIdx = Math.min(5, Math.floor(t * 5) + 1);
        if (cin.subHits < punchIdx && t > 0.08) {
          cin.subHits += 1;
          this.applyGrappleDamage(attacker, victim, 8, false);
          this.triggerShake(7);
          this.spawnFlash(victim.x, 22, 42, '#60A5FA', 8);
          this.spawnSparks(victim.x, 22, dir, 10, '#93C5FD');
          audioEngine.playBarrageHit(cin.subHits);
        }
        if (t >= 1) {
          cin.phase = 'ARENA_THROW';
          vCin.phase = 'ARENA_THROW';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.42;
          vCin.phaseDuration = 0.42;
          cin.originX = victim.x;
          cin.subHits = 0;
          audioEngine.playWhoosh(0.75);
        }
      } else if (cin.phase === 'ARENA_THROW') {
        victim.x = lerp(cin.originX, cin.targetX, t);
        victim.y = lerp(0, 245, easeOutCubic(t));
        vCin.spinAngle += dir * 13 * dt;
        if (t >= 1) {
          // Teleport flash to midair!
          this.spawnFlash(attacker.x, 70, 58, '#3B82F6', 10);
          attacker.x = clamp(victim.x - dir * 48, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
          attacker.y = victim.y - 12;
          this.spawnFlash(attacker.x, attacker.y + 70, 62, '#93C5FD', 10);

          cin.phase = 'MIDAIR_TELEPORT_BARRAGE';
          vCin.phase = 'MIDAIR_TELEPORT_BARRAGE';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.88;
          vCin.phaseDuration = 0.88;
          cin.subHits = 0;
          audioEngine.playDodge();
        }
      } else if (cin.phase === 'MIDAIR_TELEPORT_BARRAGE') {
        // Rapid midair punches (6 x 5 HP = 30 HP)
        attacker.y = 232 + Math.sin(t * Math.PI * 3) * 10;
        victim.y = 245 + Math.sin(t * Math.PI * 6) * 8;
        vCin.spinAngle = Math.sin(t * Math.PI * 8) * 0.4;
        const airIdx = Math.min(6, Math.floor(t * 6) + 1);
        if (cin.subHits < airIdx) {
          cin.subHits += 1;
          this.applyGrappleDamage(attacker, victim, 5, false);
          this.triggerShake(8);
          this.spawnFlash(victim.x, victim.y + 68, 46, '#3B82F6', 8);
          this.spawnSparks(victim.x, victim.y + 68, dir, 9, '#FBBF24');
          audioEngine.playBarrageHit(cin.subHits);
        }
        if (t >= 1) {
          cin.phase = 'MIDAIR_SLAM';
          vCin.phase = 'MIDAIR_SLAM';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.36;
          vCin.phaseDuration = 0.36;
          cin.subHits = 0;
          audioEngine.playWhoosh(0.65);
        }
      } else if (cin.phase === 'MIDAIR_SLAM') {
        // Slam straight down to the mat (15 HP)
        const fall = t * t;
        attacker.y = lerp(232, 0, fall);
        victim.y = lerp(245, 0, fall);
        vCin.spinAngle = lerp(0, -Math.PI / 2, t);
        if (t >= 1) {
          this.applyGrappleDamage(attacker, victim, 15, false);
          this.triggerShake(18);
          this.spawnShockwave(victim.x, 2, 18, 195, '#3B82F6', 'ground', 6);
          this.spawnDust(victim.x, 0, 18);
          audioEngine.playKnockoutCrash();

          cin.phase = 'AXE_KICK';
          vCin.phase = 'AXE_KICK';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.48;
          vCin.phaseDuration = 0.48;
        }
      } else {
        // AXE_KICK finisher (final 15 HP -> 100 HP total!)
        attacker.y = Math.sin(t * Math.PI) * 90;
        victim.y = 0;
        vCin.spinAngle = -Math.PI / 2;
        if (t >= 1) {
          this.applyGrappleDamage(attacker, victim, 15, true);
          this.triggerShake(20);
          this.spawnFlash(victim.x, 24, 96, '#F59E0B', 14);
          this.spawnShockwave(victim.x, 4, 20, 225, '#3B82F6', 'ground', 6.5);
          this.spawnSparks(victim.x, 24, dir, 24, '#60A5FA');
          this.spawnCallout(victim.x, 162, 'EXECUTION COMPLETE! -100', '#F59E0B', 1.35);
          audioEngine.playKnockoutCrash();
          this.endWrestlerGrapple(attacker, victim, 1.5, true);
        }
      }
    } else if (cin.kind === 'NECK_HOLD') {
      if (cin.phase === 'NECK_GRAB') {
        attacker.x = clamp(cin.originX + dir * 22 * t, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.x = clamp(attacker.x + dir * 36, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = lerp(0, 34, t);
        vCin.spinAngle = lerp(0, -0.35, t);
        if (t >= 1) {
          cin.phase = 'NECK_SLAM';
          vCin.phase = 'NECK_SLAM';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.32;
          vCin.phaseDuration = 0.32;
          audioEngine.playWhoosh(0.8);
        }
      } else {
        victim.x = clamp(attacker.x + dir * 38, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = 34 * (1 - t * t);
        vCin.spinAngle = lerp(-0.35, -Math.PI / 2, t);
        if (t >= 1) {
          const dealt = this.applyGrappleDamage(attacker, victim, 15, true);
          this.triggerShake(13);
          this.spawnShockwave(victim.x, 2, 16, 145, '#94A3B8', 'ground', 4.5);
          this.spawnFlash(victim.x, 20, 56, '#E2E8F0', 9);
          this.spawnDust(victim.x, 0, 14);
          this.spawnCallout(victim.x, 148, `NECK SLAM 1s STUN! -${dealt}`, '#E2E8F0', 1.2);
          audioEngine.playKnockoutCrash();
          this.endWrestlerGrapple(attacker, victim, 1.0, true);
        }
      }
    } else if (cin.kind === 'HAND_BREAK') {
      if (cin.phase === 'HAND_GRAB') {
        attacker.x = clamp(cin.originX + dir * 18 * t, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.x = clamp(attacker.x + dir * 38, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        if (t >= 1) {
          cin.phase = 'HAND_TWIST';
          vCin.phase = 'HAND_TWIST';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.78;
          vCin.phaseDuration = 0.78;
          cin.subHits = 0;
          audioEngine.playWhoosh(0.9);
        }
      } else if (cin.phase === 'HAND_TWIST') {
        // Zoomed-in hand twist + random ability lost
        victim.x = clamp(attacker.x + dir * 38, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        vCin.spinAngle = Math.sin(t * Math.PI * 3) * 0.14;
        if (cin.subHits === 0 && t >= 0.56) {
          cin.subHits = 1;
          this.applyGrappleDamage(attacker, victim, 10, false);
          const slots: AbilitySlot[] = ['ability1', 'ability2', 'ability3', 'special'];
          const pool = slots.filter((s) => !victim.brokenHandAbilities.includes(s));
          this.triggerShake(11);
          this.spawnFlash(victim.x - dir * 10, 74, 54, '#EF4444', 10);
          this.spawnSparks(victim.x - dir * 10, 74, dir, 14, '#F87171');
          if (pool.length > 0) {
            const lostSlot = pool[Math.floor(Math.random() * pool.length)];
            victim.brokenHandAbilities.push(lostSlot);
            const lostName =
              CLASS_DEFINITIONS[victim.fighterClass].abilities.find((a) => a.slot === lostSlot)
                ?.name ?? 'Ability';
            this.spawnCallout(victim.x, 152, `HAND BROKEN! ${lostName.toUpperCase()} LOST`, '#F87171', 1.18);
            if (attacker.slot === 'p1') {
              this.pushToast(`Broken Hand! Opponent permanently lost ${lostName}!`, '#F87171');
            } else {
              this.pushToast(`Your ${lostName} was permanently disabled by Broken Hand!`, '#EF4444');
            }
          } else {
            this.spawnCallout(victim.x, 152, 'HAND BROKEN!', '#F87171', 1.15);
          }
          audioEngine.playHeavyPunch();
        }
        if (t >= 1) {
          cin.phase = 'HAND_PUSH';
          vCin.phase = 'HAND_PUSH';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.36;
          vCin.phaseDuration = 0.36;
          cin.originX = victim.x;
          vCin.spinAngle = 0;
          audioEngine.playWhoosh(0.8);
        }
      } else {
        // HAND_PUSH: zoom back out and shove opponent away (remaining 13 HP = 23 HP total)
        victim.x = lerp(cin.originX, cin.targetX, easeOutCubic(t));
        if (t >= 1) {
          this.applyGrappleDamage(attacker, victim, 13, true);
          this.triggerShake(10);
          this.spawnFlash(victim.x, 78, 48, '#E2E8F0', 8);
          this.spawnDust(victim.x, 0, 10);
          this.spawnCallout(victim.x, 145, '-23 HAND BREAK', '#E2E8F0', 1.15);
          audioEngine.playNormalPunch();
          this.endWrestlerGrapple(attacker, victim, 0.25, false);
          victim.vx = dir * 240;
        }
      }
    } else if (cin.kind === 'SINISTER_JUDGEMENT') {
      // SINISTER JUDGEMENT: Face Punch -> Ricochet around arena -> Catch in hands -> Jump through roof into clouds (close-up) -> Zoom out & Slam down (115 HP + Broken Skull + 10s stun)
      if (cin.phase === 'SJ_UPPERCUT') {
        if (cin.subHits === 0 && t >= 0.32) {
          cin.subHits = 1;
          this.applyGrappleDamage(attacker, victim, 15, false);
          this.triggerShake(13);
          this.spawnFlash(victim.x, 114, 62, '#E2E8F0', 11);
          this.spawnShockwave(victim.x, 114, 14, 130, '#94A3B8', 'vertical', 4.5);
          this.spawnSparks(victim.x, 114, dir, 14, '#CBD5E1');
          this.spawnCallout(victim.x, 158, 'FACE CRUSH!', '#E2E8F0', 1.15);
          audioEngine.playHeavyPunch();
        }
        victim.x = lerp(
          cin.originX + dir * 36,
          clamp(cin.originX + dir * 135, ARENA_LEFT_BOUND + 25, ARENA_RIGHT_BOUND - 25),
          easeOutCubic(t)
        );
        victim.y = lerp(0, 110, easeOutCubic(t));
        vCin.spinAngle = lerp(0, -0.55, t);
        if (t >= 1) {
          cin.phase = 'SJ_RICOCHET';
          vCin.phase = 'SJ_RICOCHET';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 1.14;
          vCin.phaseDuration = 1.14;
          cin.originX = victim.x;
          cin.subHits = 0;
          audioEngine.playWhoosh(0.68);
        }
      } else if (cin.phase === 'SJ_RICOCHET') {
        // Victim ricochets wildly around the arena walls/air (4 bounces x 10 HP = 40 HP) before flying straight back into Bone Breaker's hands!
        const farWall = dir === 1 ? ARENA_RIGHT_BOUND - 8 : ARENA_LEFT_BOUND + 8;
        const nearWall = dir === 1 ? ARENA_LEFT_BOUND + 8 : ARENA_RIGHT_BOUND - 8;
        const catchX = clamp(attacker.x + dir * 42, ARENA_LEFT_BOUND + 55, ARENA_RIGHT_BOUND - 55);
        const pts = [
          { t: 0.0, x: cin.originX, y: 110 },
          { t: 0.22, x: farWall, y: 195 },
          { t: 0.48, x: nearWall, y: 270 },
          { t: 0.72, x: farWall, y: 42 },
          { t: 0.87, x: STAGE_WIDTH / 2, y: 245 },
          { t: 1.0, x: catchX, y: 48 },
        ];
        let seg = 0;
        while (seg < pts.length - 2 && t > pts[seg + 1].t) seg += 1;
        const pA = pts[seg];
        const pB = pts[seg + 1];
        const localT = clamp((t - pA.t) / (pB.t - pA.t), 0, 1);
        victim.x = lerp(pA.x, pB.x, localT);
        victim.y = lerp(pA.y, pB.y, localT) + Math.sin(localT * Math.PI) * 26;
        vCin.spinAngle += dir * 18 * dt;

        const bounceTimes = [0.22, 0.48, 0.72, 0.87];
        for (let i = 0; i < bounceTimes.length; i++) {
          if (cin.subHits === i && t >= bounceTimes[i]) {
            cin.subHits += 1;
            const bPt = pts[i + 1];
            this.applyGrappleDamage(attacker, victim, 10, false);
            this.triggerShake(9);
            this.spawnFlash(bPt.x, bPt.y + 42, 54, '#CBD5E1', 9);
            this.spawnShockwave(bPt.x, bPt.y + 42, 12, 118, '#94A3B8', 'radial', 4);
            this.spawnSparks(bPt.x, bPt.y + 42, bPt.x > STAGE_WIDTH / 2 ? -1 : 1, 12, '#E2E8F0');
            audioEngine.playHeavyPunch();
          }
        }

        if (t >= 1) {
          cin.phase = 'SJ_CATCH_HOLD';
          vCin.phase = 'SJ_CATCH_HOLD';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.24;
          vCin.phaseDuration = 0.24;
          cin.subHits = 0;
        }
      } else if (cin.phase === 'SJ_CATCH_HOLD') {
        // Caught straight in Bone Breaker's outstretched hands (15 HP)
        victim.x = clamp(attacker.x + dir * 40, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = 48;
        vCin.spinAngle = -0.25;
        if (cin.subHits === 0) {
          cin.subHits = 1;
          this.applyGrappleDamage(attacker, victim, 15, false);
          this.triggerShake(11);
          this.spawnFlash(victim.x, 76, 56, '#E2E8F0', 10);
          this.spawnShockwave(victim.x, 76, 12, 110, '#94A3B8', 'vertical', 4);
          this.spawnCallout(victim.x, 148, 'CAUGHT!', '#E2E8F0', 1.15);
          audioEngine.playNormalPunch();
        }
        if (t >= 1) {
          cin.phase = 'SJ_ROOF_ASCENT';
          vCin.phase = 'SJ_ROOF_ASCENT';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.92;
          vCin.phaseDuration = 0.92;
          cin.subHits = 0;
          this.spawnDust(attacker.x, 0, 14);
          audioEngine.playWhoosh(0.6);
        }
      } else if (cin.phase === 'SJ_ROOF_ASCENT') {
        // Jump high up while grabbing them through the roof into the clouds (close-up view)
        const rise = easeOutCubic(t);
        attacker.y = lerp(0, 820, rise);
        victim.x = clamp(attacker.x + dir * 34, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = attacker.y + 42;
        vCin.spinAngle = lerp(-0.25, -0.75, rise);

        // Roof shatter burst at altitude ~430
        if (cin.subHits === 0 && attacker.y >= 420) {
          cin.subHits = 1;
          this.triggerShake(16);
          this.spawnShockwave(attacker.x, 430, 18, 220, '#E2E8F0', 'ground', 6);
          this.spawnFlash(attacker.x, 450, 90, '#F8FAFC', 12);
          this.spawnSparks(attacker.x, 440, 1, 18, '#94A3B8');
          this.spawnSparks(attacker.x, 440, -1, 18, '#64748B');
          audioEngine.playKnockoutCrash();
        }

        if (t >= 1) {
          cin.phase = 'SJ_SKY_PEAK';
          vCin.phase = 'SJ_SKY_PEAK';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.42;
          vCin.phaseDuration = 0.42;
          cin.subHits = 0;
        }
      } else if (cin.phase === 'SJ_SKY_PEAK') {
        // Peak among the clouds in close-up: hoist overhead & wind up slam (15 HP)
        attacker.y = 820 + Math.sin(t * Math.PI) * 32;
        victim.x = clamp(attacker.x + dir * lerp(34, 16, t), ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = attacker.y + lerp(42, 68, easeOutCubic(t));
        vCin.spinAngle = lerp(-0.75, -Math.PI * 0.48, t);
        if (cin.subHits === 0 && t >= 0.45) {
          cin.subHits = 1;
          this.applyGrappleDamage(attacker, victim, 15, false);
          this.triggerShake(10);
          this.spawnFlash(victim.x, victim.y + 40, 60, '#BAE6FD', 10);
          audioEngine.playHeavyPunch();
        }
        if (t >= 1) {
          cin.phase = 'SJ_SKY_DROP';
          vCin.phase = 'SJ_SKY_DROP';
          cin.timer = 0;
          vCin.timer = 0;
          cin.phaseDuration = 0.48;
          vCin.phaseDuration = 0.48;
          cin.subHits = 0;
          audioEngine.playWhoosh(0.55);
        }
      } else {
        // SJ_SKY_DROP: plummet back down through clouds & roof, zoom out, and slam down (30 HP -> 115 HP total + Broken Skull + 10s stun!)
        const fall = t * t;
        attacker.y = lerp(820, 0, fall);
        victim.x = clamp(attacker.x + dir * 42, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        victim.y = lerp(888, 0, fall);
        vCin.spinAngle = -Math.PI / 2;

        if (cin.subHits === 0 && victim.y <= 430) {
          cin.subHits = 1;
          this.spawnShockwave(victim.x, 430, 14, 160, '#BAE6FD', 'ground', 4.5);
          this.spawnDust(victim.x, 430, 10);
        }

        if (t >= 1) {
          attacker.y = 0;
          victim.y = 0;
          this.applyGrappleDamage(attacker, victim, 30, true);
          victim.brokenSkull = true;
          this.triggerShake(22);
          this.spawnShockwave(victim.x, 4, 22, 240, '#E2E8F0', 'ground', 7);
          this.spawnShockwave(victim.x, 12, 16, 175, '#EF4444', 'vertical', 5);
          this.spawnFlash(victim.x, 26, 98, '#EF4444', 14);
          this.spawnSparks(victim.x, 24, dir, 24, '#F87171');
          this.spawnDust(victim.x, 0, 24);
          this.spawnCallout(victim.x, 164, 'SINISTER JUDGEMENT! 10s STUN -115', '#EF4444', 1.35);
          if (attacker.slot === 'p1') {
            this.pushToast('Sinister Judgement! Broken Skull (25% ability stun) + 10s Stun!', '#EF4444');
          } else {
            this.pushToast('Skull Broken! Abilities have 25% chance to stun 1s!', '#EF4444');
          }
          audioEngine.playKnockoutCrash();
          this.endWrestlerGrapple(attacker, victim, 10.0, true);
        }
      }
    }

    this.recordTrails(attacker, dt);
    this.recordTrails(victim, dt);
    this.fadeTrails(attacker, dt);
    this.fadeTrails(victim, dt);
  }

  private cloneFighterForReplay(f: FighterState): ReplayFighterFrame {
    return {
      slot: f.slot,
      fighterClass: f.fighterClass,
      isAltPalette: f.isAltPalette,
      x: f.x,
      y: f.y,
      vx: f.vx,
      vy: f.vy,
      facing: f.facing,
      hp: f.hp,
      trailHp: f.trailHp,
      maxHp: f.maxHp,
      shieldHp: f.shieldHp,
      maxShield: f.maxShield,
      shieldBroken: f.shieldBroken,
      shieldPermanentlyBroken: f.shieldPermanentlyBroken,
      animState: f.animState,
      stateTime: f.stateTime,
      stateDuration: f.stateDuration,
      subStep: f.subStep,
      flooredTimer: f.flooredTimer,
      enragedTimer: f.enragedTimer,
      chargeTimer: f.chargeTimer,
      treadmillSpeedTimer: f.treadmillSpeedTimer,
      flow: f.flow,
      blackAuraTimer: f.blackAuraTimer,
      brokenHandAbilities: [...f.brokenHandAbilities],
      brokenSkull: f.brokenSkull,
      daggerBleedRemaining: f.daggerBleedRemaining,
      hitFlashTimer: f.hitFlashTimer,
      knockoutCinematic: { ...f.knockoutCinematic },
      grappleCinematic: { ...f.grappleCinematic },
      afterimages: f.afterimages.map((g) => ({ ...g })),
      limbTrail: f.limbTrail.map((t) => ({ ...t })),
    };
  }

  private recordReplayFrame(): void {
    this.replayBuffer.push({
      globalTime: this.globalTime,
      p1: this.cloneFighterForReplay(this.p1),
      p2: this.cloneFighterForReplay(this.p2),
      particles: this.particles.map((p) => ({ ...p })),
      shockwaves: this.shockwaves.map((s) => ({ ...s })),
      slashes: this.slashes.map((s) => ({ ...s })),
      flashes: this.flashes.map((f) => ({ ...f })),
      callouts: this.callouts.map((c) => ({ ...c })),
    });
    const cutoff = this.globalTime - 2.6;
    while (this.replayBuffer.length > 0 && this.replayBuffer[0].globalTime < cutoff) {
      this.replayBuffer.shift();
    }
  }

  private triggerKoLeadout(): void {
    this.koPendingReplay = true;
    this.koLeadoutTimer = 0.68;
    this.hitstopTimer = 0.16;
    this.triggerShake(16);
    this.camera.cinematicDim = 0.65;
    this.bannerText = 'K.O.!';
    this.bannerSubtext = 'FINISHER';

    if (this.p1.hp <= 0) {
      this.p1.animState = 'DEFEAT';
      this.p1.stateTime = 0;
      this.p1.stateDuration = 2.4;
    }
    if (this.p2.hp <= 0) {
      this.p2.animState = 'DEFEAT';
      this.p2.stateTime = 0;
      this.p2.stateDuration = 2.4;
    }
    audioEngine.playKnockoutCrash();
  }

  private beginKoFinisherReplay(windowSeconds: number): void {
    if (this.p1.hp <= 0 && this.p2.hp <= 0) this.winner = 'draw';
    else if (this.p2.hp <= 0) this.winner = 'p1';
    else this.winner = 'p2';

    const startCutoff = this.globalTime - windowSeconds;
    const clip = this.replayBuffer.filter((fr) => fr.globalTime >= startCutoff);
    if (clip.length < 3) {
      this.finishMatchByKo();
      return;
    }

    this.replayFrames = clip;
    this.replayFrameIndex = 0;
    this.replayPlaybackTime = clip[0].globalTime;
    this.replayEndHold = 0.65;
    this.replayImpactTriggered = false;
    this.phase = 'KO_REPLAY';
    this.bannerText = null;
    this.bannerSubtext = null;
    this.camera.cinematicDim = 0.28;
    audioEngine.playWhoosh(0.62);
  }

  public skipKoReplay(): void {
    if (this.phase !== 'KO_REPLAY') return;
    this.finishMatchByKo();
  }

  private stepKoReplay(dt: number): void {
    if (this.replayFrames.length === 0) {
      this.finishMatchByKo();
      return;
    }

    const lastIdx = this.replayFrames.length - 1;
    const endTime = this.replayFrames[lastIdx].globalTime;

    if (this.replayPlaybackTime < endTime) {
      this.replayPlaybackTime = Math.min(endTime, this.replayPlaybackTime + dt * 0.42);
      while (
        this.replayFrameIndex < lastIdx &&
        this.replayFrames[this.replayFrameIndex + 1].globalTime <= this.replayPlaybackTime
      ) {
        this.replayFrameIndex += 1;
      }

      const frame = this.replayFrames[this.replayFrameIndex];
      if (!this.replayImpactTriggered && (frame.p1.hp <= 0 || frame.p2.hp <= 0)) {
        this.replayImpactTriggered = true;
        this.triggerShake(13);
        this.camera.cinematicDim = 0.6;
        audioEngine.playHeavyPunch();
      }
    } else {
      this.replayFrameIndex = lastIdx;
      this.replayEndHold -= dt;
      if (this.replayEndHold <= 0) {
        this.finishMatchByKo();
        return;
      }
    }

    // Close-up 2D camera zoom tracking the finisher impact and dying fighter
    const f = this.replayFrames[this.replayFrameIndex];
    const victim =
      this.winner === 'p1' ? f.p2 : this.winner === 'p2' ? f.p1 : f.p2;
    const attacker = victim === f.p1 ? f.p2 : f.p1;

    const span = Math.abs(attacker.x - victim.x);
    const focusX =
      this.winner === 'draw'
        ? (f.p1.x + f.p2.x) * 0.5
        : span > 260
        ? victim.x
        : victim.x * 0.62 + attacker.x * 0.38;
    const focusY = 126 - (victim.y * 0.65 + attacker.y * 0.35);

    const impactBonus = this.replayImpactTriggered ? 0.16 : 0;
    const targetZoom = clamp(2.05 - Math.max(0, span - 140) / 700 + impactBonus, 1.42, 2.18);

    const smooth = 1 - Math.exp(-dt * 8.5);
    this.camera.x += (clamp(focusX, ARENA_LEFT_BOUND - 140, ARENA_RIGHT_BOUND + 140) - this.camera.x) * smooth;
    this.camera.y += (focusY - this.camera.y) * smooth;
    this.camera.zoom += (targetZoom - this.camera.zoom) * smooth;
  }

  private finishMatchByKo(): void {
    this.phase = 'FINISHED';
    this.koPendingReplay = false;
    this.camera.cinematicDim = 0;
    this.triggerShake(14);
    if (this.p1.hp <= 0 && this.p2.hp <= 0) {
      this.winner = 'draw';
      this.p1.animState = 'DEFEAT';
      this.p2.animState = 'DEFEAT';
      this.bannerText = 'DOUBLE KO!';
      this.bannerSubtext = 'DRAW MATCH';
      audioEngine.playVictory(false);
    } else if (this.p2.hp <= 0) {
      this.winner = 'p1';
      this.p1.animState = 'VICTORY';
      this.p1.stateTime = 0;
      this.p2.animState = 'DEFEAT';
      this.p2.stateTime = 0;
      this.p2.stateDuration = 2.4;
      this.bannerText = 'KNOCKOUT!';
      this.bannerSubtext = `${CLASS_DEFINITIONS[this.p1.fighterClass].name.toUpperCase()} VICTORY`;
      this.pushToast('Fighter Defeated!', '#10B981');
      audioEngine.playVictory(true);
    } else {
      this.winner = 'p2';
      this.p2.animState = 'VICTORY';
      this.p2.stateTime = 0;
      this.p1.animState = 'DEFEAT';
      this.p1.stateTime = 0;
      this.p1.stateDuration = 2.4;
      this.bannerText = 'DEFEATED!';
      this.bannerSubtext = `${CLASS_DEFINITIONS[this.p2.fighterClass].name.toUpperCase()} WINS`;
      this.pushToast('Fighter Defeated!', '#EF4444');
      audioEngine.playVictory(false);
    }
  }

  private finishFfaMatch(): void {
    this.phase = 'FINISHED';
    this.camera.cinematicDim = 0;
    this.triggerShake(16);
    if (this.p1.hp > 0) {
      this.winner = 'p1';
      this.p1.animState = 'VICTORY';
      this.p1.stateTime = 0;
      this.bannerText = 'CHAMPION!';
      this.bannerSubtext = `${CLASS_DEFINITIONS[this.p1.fighterClass].name.toUpperCase()} WINS FFA BRAWL!`;
      this.pushToast('VICTORY! All opponents eliminated!', '#10B981');
      audioEngine.playVictory(true);
    } else {
      this.winner = 'p2';
      this.p1.animState = 'DEFEAT';
      this.p1.stateTime = 0;
      this.p1.stateDuration = 999;
      const survivingBot = this.fighters.slice(1).find((b) => b.hp > 0);
      if (survivingBot) {
        survivingBot.animState = 'VICTORY';
        survivingBot.stateTime = 0;
        this.bannerSubtext = `${CLASS_DEFINITIONS[survivingBot.fighterClass].name.toUpperCase()} WINS FFA BRAWL`;
      } else {
        this.bannerSubtext = 'ELIMINATED FROM FFA BRAWL';
      }
      this.bannerText = 'DEFEATED!';
      this.pushToast('You were eliminated!', '#EF4444');
      audioEngine.playVictory(false);
    }
  }

  private getNearestAliveOpponent(fighter: FighterState): FighterState {
    let nearest: FighterState | null = null;
    let minDist = Infinity;
    for (const other of this.fighters) {
      if (
        other === fighter ||
        other.hp <= 0 ||
        other.animState === 'DEFEAT' ||
        other.teamId === fighter.teamId
      ) {
        continue;
      }
      const dist = Math.abs(other.x - fighter.x);
      if (dist < minDist) {
        minDist = dist;
        nearest = other;
      }
    }
    if (!nearest) {
      for (const other of this.fighters) {
        if (other !== fighter) return other;
      }
      return fighter;
    }
    return nearest;
  }

  private finishMatchByTime(): void {
    this.phase = 'FINISHED';
    this.bannerText = 'TIME OVER';

    if (this.mode === 'ffa') {
      let bestFighter = this.fighters[0];
      for (const f of this.fighters) {
        if (f.hp > bestFighter.hp) {
          bestFighter = f;
        }
      }
      if (bestFighter === this.p1) {
        this.winner = 'p1';
        this.p1.animState = 'VICTORY';
        this.p1.stateTime = 0;
        this.bannerSubtext = `${CLASS_DEFINITIONS[this.p1.fighterClass].name.toUpperCase()} WINS FFA BY HP!`;
        audioEngine.playVictory(true);
      } else {
        this.winner = 'p2';
        bestFighter.animState = 'VICTORY';
        bestFighter.stateTime = 0;
        this.p1.animState = this.p1.hp > 0 ? 'IDLE' : 'DEFEAT';
        this.bannerSubtext = `${CLASS_DEFINITIONS[bestFighter.fighterClass].name.toUpperCase()} WINS FFA BY HP`;
        audioEngine.playVictory(false);
      }
      return;
    }

    if (this.p1.hp === this.p2.hp) {
      this.winner = 'draw';
      this.bannerSubtext = 'DRAW MATCH';
      audioEngine.playVictory(false);
    } else if (this.p1.hp > this.p2.hp) {
      this.winner = 'p1';
      this.p1.animState = 'VICTORY';
      this.p2.animState = 'DEFEAT';
      this.p2.stateDuration = 2.4;
      this.bannerSubtext = `${CLASS_DEFINITIONS[this.p1.fighterClass].name.toUpperCase()} WINS BY HP`;
      audioEngine.playVictory(true);
    } else {
      this.winner = 'p2';
      this.p2.animState = 'VICTORY';
      this.p1.animState = 'DEFEAT';
      this.p1.stateDuration = 2.4;
      this.bannerSubtext = `${CLASS_DEFINITIONS[this.p2.fighterClass].name.toUpperCase()} WINS BY HP`;
      audioEngine.playVictory(false);
    }
  }

  private recordPracticeDamage(
    attacker: FighterState,
    defender: FighterState,
    damage: number
  ): void {
    if (this.demoMode || this.mode !== 'practice' || damage <= 0) return;

    if (defender.slot === 'p1') {
      this.practicePlayerHealTimer = 2.0;
      return;
    }

    if (attacker.slot !== 'p1' || defender.slot !== 'p2') return;

    this.practiceLastHit = damage;
    this.practiceComboHits += 1;
    this.practiceComboDamage += damage;
    this.practiceTotalDamage += damage;
    this.practiceComboResetTimer = 0.85;
    this.practiceDummyHealTimer = 1.45;
    if (this.practiceComboDamage > this.practiceBestComboDamage) {
      this.practiceBestComboDamage = this.practiceComboDamage;
      this.practiceBestComboHits = this.practiceComboHits;
    }
  }

  private stepPracticeMaintenance(dt: number): void {
    if (this.demoMode || this.mode !== 'practice') return;

    if (this.instantCooldowns) {
      this.p1.cooldowns.normal = 0;
      this.p1.cooldowns.ability1 = 0;
      this.p1.cooldowns.ability2 = 0;
      this.p1.cooldowns.ability3 = 0;
      this.p1.cooldowns.special = 0;
      this.p1.momentumDashResets = 0;
    }

    const dummyBusy =
      this.p2.animState === 'HIT' ||
      this.p2.animState === 'STUNNED' ||
      this.p2.flooredTimer > 0 ||
      this.p2.knockoutCinematic.active ||
      this.p2.grappleCinematic.active ||
      this.p1.knockoutCinematic.active ||
      this.p1.grappleCinematic.active;

    if (dummyBusy) {
      this.practiceComboResetTimer = 0.85;
      this.practiceDummyHealTimer = 1.45;
    } else {
      if (this.practiceComboHits > 0) {
        this.practiceComboResetTimer -= dt;
        if (this.practiceComboResetTimer <= 0) {
          this.practiceComboHits = 0;
          this.practiceComboDamage = 0;
        }
      }
      if (this.p2.hp < MAX_HP) {
        this.practiceDummyHealTimer -= dt;
        if (this.practiceDummyHealTimer <= 0) {
          this.p2.hp = MAX_HP;
          this.p2.trailHp = MAX_HP;
          this.spawnCallout(this.p2.x, 148, 'HP RESTORED', '#38BDF8', 0.95);
        }
      }
    }

    if (
      this.p1.hp < MAX_HP &&
      this.p1.animState !== 'HIT' &&
      this.p1.animState !== 'STUNNED' &&
      !this.p1.grappleCinematic.active &&
      !this.p1.knockoutCinematic.active
    ) {
      this.practicePlayerHealTimer -= dt;
      if (this.practicePlayerHealTimer <= 0) {
        this.p1.hp = MAX_HP;
        this.p1.trailHp = MAX_HP;
      }
    }

    if (
      this.dummyBehavior === 'blocking' &&
      (this.p2.shieldBroken || this.p2.shieldPermanentlyBroken)
    ) {
      this.practiceDummyShieldTimer -= dt;
      if (this.practiceDummyShieldTimer <= 0) {
        this.p2.shieldHp = MAX_SHIELD;
        this.p2.shieldBroken = false;
        this.p2.shieldPermanentlyBroken = false;
        this.spawnCallout(this.p2.x, 152, 'SHIELD RESTORED', '#38BDF8', 0.95);
      }
    }
  }

  private computeDummyInput(
    dummy: FighterState,
    target: FighterState,
    dt: number
  ): FighterInput {
    const input: FighterInput = {
      left: false,
      right: false,
      jump: false,
      crouch: false,
      block: false,
      normalAttack: false,
      ability1: false,
      ability2: false,
      ability3: false,
      special: false,
      dodge: false,
    };

    if (this.dummyBehavior === 'idle') {
      return input;
    }

    if (this.dummyBehavior === 'blocking') {
      if (!dummy.shieldBroken && !dummy.shieldPermanentlyBroken && dummy.shieldHp > 0) {
        input.block = true;
      }
      return input;
    }

    // Attacking Dummy: walks into range and swings on a steady, readable cadence
    // without blocking or dodging so players can test counters, blocks, and dodges.
    const dist = Math.abs(target.x - dummy.x);
    const targetLeft = target.x < dummy.x;

    if (dist > 114) {
      if (targetLeft) input.left = true;
      else input.right = true;
      return input;
    }

    this.dummyAttackTimer -= dt;
    if (this.dummyAttackTimer <= 0) {
      this.dummyAttackTimer = 1.15;
      const step = this.dummyAttackStep % 4;
      this.dummyAttackStep += 1;
      if (step === 2 && dummy.cooldowns.ability1 <= 0) {
        input.ability1 = true;
      } else if (step === 3 && dummy.cooldowns.ability2 <= 0) {
        input.ability2 = true;
      } else if (dummy.cooldowns.normal <= 0) {
        input.normalAttack = true;
      }
    }

    return input;
  }

  private computeAiInput(
    ai: FighterState,
    target: FighterState,
    diff: Difficulty,
    dt: number
  ): FighterInput {
    const input: FighterInput = {
      left: false,
      right: false,
      jump: false,
      crouch: false,
      block: false,
      normalAttack: false,
      ability1: false,
      ability2: false,
      ability3: false,
      special: false,
      dodge: false,
    };

    const mem = this.aiTimers[ai.slot];
    const dist = Math.abs(target.x - ai.x);
    const targetLeft = target.x < ai.x;

    // Genuine difficulty curves obeying exact cooldown & rule constraints
    const cfg = {
      easy: {
        reactMin: 0.52,
        reactMax: 0.85,
        abilityProb: 0.14,
        blockProb: 0.12,
        counterProb: 0.04,
        dodgeProb: 0.05,
        mistakeProb: 0.32,
      },
      normal: {
        reactMin: 0.25,
        reactMax: 0.42,
        abilityProb: 0.46,
        blockProb: 0.36,
        counterProb: 0.2,
        dodgeProb: 0.16,
        mistakeProb: 0.12,
      },
      hard: {
        reactMin: 0.11,
        reactMax: 0.2,
        abilityProb: 0.78,
        blockProb: 0.65,
        counterProb: 0.4,
        dodgeProb: 0.3,
        mistakeProb: 0.02,
      },
    }[diff];

    const canAiBlock =
      !ai.shieldBroken && !ai.shieldPermanentlyBroken && ai.shieldHp > 15;

    mem.react -= dt;
    if (mem.react <= 0) {
      mem.react = cfg.reactMin + Math.random() * (cfg.reactMax - cfg.reactMin);

      const targetSwinging =
        target.animState === 'NORMAL_ATTACK' ||
        target.animState === 'ABILITY_1' ||
        target.animState === 'ABILITY_2' ||
        (target.animState === 'SPECIAL' && target.fighterClass === 'boxer');

      // Defensive decisions when player attacks in melee range
      if (targetSwinging && dist < 150) {
        const r = Math.random();
        if (
          r < cfg.counterProb &&
          ai.fighterClass !== 'wrestler' &&
          ai.fighterClass !== 'bone_breaker' &&
          ai.fighterClass !== 'sky_assassin' &&
          ai.fighterClass !== 'momentumist' &&
          ai.cooldowns.ability3 <= 0 &&
          !ai.brokenHandAbilities.includes('ability3')
        ) {
          input.ability3 = true;
          return input;
        } else if (
          ai.fighterClass === 'sky_assassin' &&
          r < cfg.abilityProb * 0.45 &&
          ai.cooldowns.ability1 <= 0 &&
          !ai.brokenHandAbilities.includes('ability1')
        ) {
          input.ability1 = true;
          return input;
        } else if (r < cfg.counterProb + cfg.dodgeProb) {
          input.dodge = true;
          return input;
        } else if (canAiBlock && r < cfg.counterProb + cfg.dodgeProb + cfg.blockProb) {
          mem.intent = 'block';
        } else {
          mem.intent = 'retreat';
        }
      } else if (
        ai.fighterClass === 'sky_assassin' &&
        ai.y > 180 &&
        ai.cooldowns.normal <= 0 &&
        dist < 280
      ) {
        // Sky Assassin AI executes diving Quick Punch from high altitude
        input.normalAttack = true;
        return input;
      } else if (
        ai.fighterClass === 'wrestler' &&
        ai.cooldowns.special <= 0 &&
        !ai.brokenHandAbilities.includes('special') &&
        target.flooredTimer > 0 &&
        Math.random() < Math.max(0.55, cfg.abilityProb)
      ) {
        // Wrestler AI executes Final Execution whenever opponent is floored!
        input.special = true;
        return input;
      } else if (
        ai.fighterClass === 'bone_breaker' &&
        ai.cooldowns.ability3 <= 0 &&
        !ai.brokenHandAbilities.includes('ability3') &&
        ai.flow < 100 &&
        Math.random() < Math.max(0.42, cfg.abilityProb)
      ) {
        // Bone Breaker AI builds Flow toward 100%
        input.ability3 = true;
        return input;
      } else if (
        ai.fighterClass === 'momentumist' &&
        ai.cooldowns.ability1 <= 0 &&
        !ai.brokenHandAbilities.includes('ability1') &&
        ai.chargeTimer <= 0 &&
        Math.random() < Math.max(0.5, cfg.abilityProb)
      ) {
        // Momentumist AI pops Charge for 2x speed & aura
        input.ability1 = true;
        return input;
      } else if (Math.random() < cfg.mistakeProb) {
        // Easy bot makes frequent spacing/idle mistakes
        mem.intent = Math.random() < 0.5 ? 'idle' : 'retreat';
      } else if (dist > 118) {
        // Activate Karate Enragement, Sky Assassin Sneakish Dagger, or Momentumist Obliteration Ram at range
        if (
          (ai.fighterClass === 'karate' ||
            ai.fighterClass === 'sky_assassin' ||
            ai.fighterClass === 'momentumist') &&
          ai.cooldowns.special <= 0 &&
          !ai.brokenHandAbilities.includes('special') &&
          (ai.fighterClass !== 'karate' || (ai.enragedTimer <= 0 && dist < 320)) &&
          Math.random() < cfg.abilityProb
        ) {
          input.special = true;
          return input;
        }
        if (
          (ai.fighterClass === 'sky_assassin' || ai.fighterClass === 'momentumist') &&
          ai.cooldowns.ability2 <= 0 &&
          !ai.brokenHandAbilities.includes('ability2') &&
          dist > 165 &&
          dist < 420 &&
          Math.random() < cfg.abilityProb * 0.65
        ) {
          if (targetLeft) input.left = true;
          else input.right = true;
          input.ability2 = true;
          return input;
        }
        mem.intent = 'approach';
        if (dist > 240 && Math.random() < (diff === 'hard' ? 0.16 : 0.06)) {
          input.jump = true;
        }
      } else {
        // In fighting range: obey real cooldowns, Flow gate, and Broken Hand locks!
        if (
          ai.cooldowns.special <= 0 &&
          !ai.brokenHandAbilities.includes('special') &&
          (ai.fighterClass !== 'wrestler' || target.flooredTimer > 0) &&
          (ai.fighterClass !== 'bone_breaker' || ai.flow >= 100) &&
          Math.random() < cfg.abilityProb * 0.85
        ) {
          input.special = true;
          return input;
        }
        if (
          (ai.fighterClass === 'wrestler' ||
            ai.fighterClass === 'sky_assassin' ||
            ai.fighterClass === 'momentumist') &&
          ai.cooldowns.ability3 <= 0 &&
          !ai.brokenHandAbilities.includes('ability3') &&
          Math.random() < cfg.abilityProb * 0.75
        ) {
          input.ability3 = true;
          return input;
        }
        if (
          ai.cooldowns.ability2 <= 0 &&
          !ai.brokenHandAbilities.includes('ability2') &&
          Math.random() < cfg.abilityProb
        ) {
          input.ability2 = true;
          return input;
        }
        if (
          ai.cooldowns.ability1 <= 0 &&
          !ai.brokenHandAbilities.includes('ability1') &&
          Math.random() < cfg.abilityProb
        ) {
          input.ability1 = true;
          return input;
        }
        if (ai.cooldowns.normal <= 0 && Math.random() < (diff === 'easy' ? 0.45 : 0.82)) {
          input.normalAttack = true;
          mem.intent = 'idle';
          return input;
        }
        mem.intent = canAiBlock && Math.random() >= 0.45 ? 'block' : 'retreat';
      }
    }

    if (mem.intent === 'block' && (!canAiBlock || ai.shieldHp <= 5)) {
      mem.intent = 'retreat';
    }

    if (mem.intent === 'approach') {
      if (targetLeft) input.left = true;
      else input.right = true;
    } else if (mem.intent === 'retreat') {
      if (targetLeft) input.right = true;
      else input.left = true;
    } else if (mem.intent === 'block' && canAiBlock) {
      input.block = true;
    }

    return input;
  }

  private recordTrails(f: FighterState, dt: number): void {
    if (
      f.animState === 'DODGE' ||
      ((f.fighterClass === 'sky_assassin' || f.fighterClass === 'momentumist') &&
        (f.animState === 'ABILITY_2' ||
          f.animState === 'ABILITY_3_EXECUTE' ||
          (f.animState === 'NORMAL_ATTACK' && f.skyDiveStartY > 0))) ||
      f.knockoutCinematic.active ||
      (f.grappleCinematic.active &&
        (f.grappleCinematic.kind === 'EXECUTION' ||
          f.grappleCinematic.kind === 'SINISTER_JUDGEMENT' ||
          f.grappleCinematic.kind === 'HUMAN_TREADMILL' ||
          f.grappleCinematic.kind === 'OBLITERATION_RAM')) ||
      f.enragedTimer > 0 ||
      f.chargeTimer > 0 ||
      f.treadmillSpeedTimer > 0 ||
      f.blackAuraTimer > 0
    ) {
      this.afterimageTick -= dt;
      if (this.afterimageTick <= 0) {
        this.afterimageTick = 0.04;
        f.afterimages.push({
          x: f.x,
          y: f.y,
          facing: f.facing,
          state: f.animState,
          stateTime: f.stateTime,
          stateDuration: f.stateDuration,
          subStep: f.subStep,
          alpha: f.animState === 'DODGE' ? 0.45 : 0.34,
          tint:
            f.enragedTimer > 0
              ? '#EF4444'
              : f.fighterClass === 'momentumist'
              ? '#1D4ED8'
              : f.fighterClass === 'sky_assassin'
              ? '#9333EA'
              : f.fighterClass === 'bone_breaker'
              ? '#475569'
              : f.fighterClass === 'wrestler'
              ? '#3B82F6'
              : f.animState === 'DODGE'
              ? '#38BDF8'
              : '#F59E0B',
        });
      }
    }

    const activeSwing =
      f.animState === 'NORMAL_ATTACK' ||
      f.animState === 'ABILITY_1' ||
      f.animState === 'ABILITY_2' ||
      f.animState === 'ABILITY_3_EXECUTE' ||
      (f.animState === 'SPECIAL' && f.fighterClass !== 'karate');

    if (activeSwing) {
      const isKick =
        (f.fighterClass === 'karate' &&
          (f.animState === 'ABILITY_1' ||
            f.animState === 'ABILITY_3_EXECUTE' ||
            (f.animState === 'NORMAL_ATTACK' && f.subStep % 2 === 1))) ||
        (f.fighterClass === 'wrestler' &&
          f.animState === 'SPECIAL' &&
          f.grappleCinematic.phase === 'AXE_KICK') ||
        (f.fighterClass === 'momentumist' &&
          (f.grappleCinematic.phase === 'TM_AXE_KICK' ||
            f.grappleCinematic.phase === 'OR_MOON_AXE_KICK'));
      const tip = getActiveLimbWorldPos(f, this.globalTime, isKick);
      const isKnife = f.fighterClass === 'karate' && f.animState === 'ABILITY_2';
      f.limbTrail.push({
        x: tip.x,
        y: tip.y,
        alpha: 0.92,
        color:
          f.enragedTimer > 0
            ? '#EF4444'
            : f.fighterClass === 'momentumist'
            ? '#38BDF8'
            : f.fighterClass === 'sky_assassin'
            ? '#C084FC'
            : f.fighterClass === 'bone_breaker'
            ? '#94A3B8'
            : f.fighterClass === 'wrestler'
            ? '#60A5FA'
            : isKnife
            ? '#38BDF8'
            : f.animState === 'SPECIAL'
            ? '#F59E0B'
            : '#F8FAFC',
        width: isKnife ? 14 : f.animState === 'SPECIAL' ? 18 : 10,
      });
      if (f.limbTrail.length > 9) f.limbTrail.shift();
    }
  }

  private fadeTrails(f: FighterState, dt: number): void {
    for (let i = f.afterimages.length - 1; i >= 0; i--) {
      f.afterimages[i].alpha -= dt * 2.4;
      if (f.afterimages[i].alpha <= 0) f.afterimages.splice(i, 1);
    }
    for (let i = f.limbTrail.length - 1; i >= 0; i--) {
      f.limbTrail[i].alpha -= dt * 5.2;
      if (f.limbTrail[i].alpha <= 0) f.limbTrail.splice(i, 1);
    }
  }

  private triggerShake(intensity: number): void {
    if (!this.screenShakeEnabled) return;
    this.camera.shakeIntensity = Math.max(this.camera.shakeIntensity, intensity);
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'KO_REPLAY') {
      if (this.camera.shakeIntensity > 0.1 && this.screenShakeEnabled) {
        this.camera.shakeX = (Math.random() - 0.5) * 2 * this.camera.shakeIntensity;
        this.camera.shakeY = (Math.random() - 0.5) * 2 * this.camera.shakeIntensity;
        this.camera.shakeIntensity *= Math.exp(-dt * 12);
      } else {
        this.camera.shakeIntensity = 0;
        this.camera.shakeX = 0;
        this.camera.shakeY = 0;
      }
      this.camera.cinematicDim = Math.max(0.18, this.camera.cinematicDim - dt * 0.85);
      return;
    }

    const livingFighters = this.fighters.filter((f) => f.hp > 0 && f.animState !== 'DEFEAT');
    const trackedFighters = livingFighters.length > 0 ? livingFighters : this.fighters;
    let minX = trackedFighters[0].x;
    let maxX = trackedFighters[0].x;
    let sumX = 0;
    let maxY = 0;
    for (const f of trackedFighters) {
      const cx = clamp(f.x, ARENA_LEFT_BOUND - 100, ARENA_RIGHT_BOUND + 100);
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      sumX += cx;
      if (f.y > maxY) maxY = f.y;
    }
    const midX = sumX / trackedFighters.length;
    const span = Math.abs(maxX - minX);

    const extraH = Math.max(0, maxY - 170);
    let targetZoom = clamp(1.15 - span / 1900 - extraH / 980, 0.58, 1.1);
    let targetX = clamp(midX, STAGE_WIDTH / 2 - 200, STAGE_WIDTH / 2 + 200);
    let targetY = maxY > 170 ? -clamp(extraH * 0.44, 0, 160) : clamp(maxY * 0.18, 0, 60);

    if (this.koPendingReplay) {
      const victim = this.p1.hp <= 0 ? this.p1 : this.p2;
      targetX = victim.x * 0.65 + midX * 0.35;
      targetY = 85 - victim.y * 0.5;
      targetZoom = 1.48;
    } else if (this.fighters.some((f) => f.grappleCinematic.active)) {
      const gFighter = this.fighters.find((f) => f.grappleCinematic.active)!;
      const g = gFighter.grappleCinematic;
      if (g.phase === 'HAND_TWIST') {
        targetX = midX;
        targetY = 38;
        targetZoom = 1.85;
      } else if (g.phase === 'TM_TREADMILL_RUN') {
        targetX = gFighter.x;
        targetY = 44;
        targetZoom = 1.92;
      } else if (g.phase === 'OR_REWIND') {
        targetX = gFighter.x;
        targetY = 42;
        targetZoom = 1.78;
      } else if (g.phase === 'OR_RAM_CHARGE') {
        targetX = clamp(gFighter.x + g.dir * 80, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
        targetY = 34;
        targetZoom = 1.38;
      } else if (g.phase === 'OR_MOON_LAUNCH') {
        const gt = g.phaseDuration > 0 ? clamp(g.timer / g.phaseDuration, 0, 1) : 1;
        targetX = gFighter.x;
        targetY = 126 - gFighter.y;
        targetZoom = lerp(1.18, 1.48, easeOutCubic(gt));
      } else if (g.phase === 'OR_MOON_AXE_KICK') {
        const gt = g.phaseDuration > 0 ? clamp(g.timer / g.phaseDuration, 0, 1) : 1;
        targetX = gFighter.x;
        targetY = Math.min(20, 126 - gFighter.y * (1 - gt * 0.25));
        targetZoom = lerp(1.48, 0.98, easeOutCubic(gt));
      } else if (g.phase === 'SJ_ROOF_ASCENT') {
        const gt = g.phaseDuration > 0 ? clamp(g.timer / g.phaseDuration, 0, 1) : 1;
        targetX = midX;
        targetY = 126 - gFighter.y;
        targetZoom = lerp(1.06, 2.08, easeOutCubic(clamp((gt - 0.15) / 0.7, 0, 1)));
      } else if (g.phase === 'SJ_SKY_PEAK') {
        targetX = midX;
        targetY = 126 - gFighter.y;
        targetZoom = 2.12;
      } else if (g.phase === 'SJ_SKY_DROP') {
        const gt = g.phaseDuration > 0 ? clamp(g.timer / g.phaseDuration, 0, 1) : 1;
        targetX = midX;
        targetY = Math.min(20, 126 - gFighter.y * (1 - gt * 0.35));
        targetZoom = lerp(2.05, 1.02, easeOutCubic(gt));
      }
    }

    const smooth = 1 - Math.exp(-dt * 8);
    this.camera.x += (targetX - this.camera.x) * smooth;
    this.camera.y += (targetY - this.camera.y) * smooth;
    this.camera.zoom += (targetZoom - this.camera.zoom) * smooth;

    if (this.camera.shakeIntensity > 0.1 && this.screenShakeEnabled) {
      this.camera.shakeX = (Math.random() - 0.5) * 2 * this.camera.shakeIntensity;
      this.camera.shakeY = (Math.random() - 0.5) * 2 * this.camera.shakeIntensity;
      this.camera.shakeIntensity *= Math.exp(-dt * 12);
    } else {
      this.camera.shakeIntensity = 0;
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }

    this.camera.cinematicDim = Math.max(0, this.camera.cinematicDim - dt * 1.1);
  }

  private updateVfx(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= p.gravity * dt;
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].life -= dt;
      if (this.shockwaves[i].life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].life -= dt;
      if (this.flashes[i].life <= 0) this.flashes.splice(i, 1);
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y += c.vy * dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  private spawnDust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 36,
        y: y + 4,
        vx: (Math.random() - 0.5) * 145,
        vy: 30 + Math.random() * 85,
        size: 5 + Math.random() * 5,
        life: 0.42,
        maxLife: 0.42,
        color: 'rgba(203, 213, 225, 0.5)',
        gravity: 160,
        kind: 'dust',
      });
    }
  }

  private spawnSparks(
    x: number,
    y: number,
    dir: 1 | -1,
    count: number,
    color: string
  ): void {
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 1.8;
      const spd = 220 + Math.random() * 320;
      this.particles.push({
        x,
        y,
        vx: dir * Math.cos(spread) * spd * (Math.random() > 0.2 ? 1 : -0.6),
        vy: Math.sin(spread) * spd + 85,
        size: 2.2 + Math.random() * 2.2,
        life: 0.28,
        maxLife: 0.28,
        color: i % 3 === 0 ? '#FFFFFF' : color,
        gravity: 650,
        kind: 'spark',
      });
    }
  }

  private spawnShockwave(
    x: number,
    y: number,
    radius: number,
    maxRadius: number,
    color: string,
    orientation: 'ground' | 'vertical' | 'radial',
    lineWidth: number
  ): void {
    this.shockwaves.push({
      x,
      y,
      radius,
      maxRadius,
      life: 0.34,
      maxLife: 0.34,
      color,
      orientation,
      lineWidth,
    });
  }

  private spawnFlash(
    x: number,
    y: number,
    radius: number,
    color: string,
    spikes: number
  ): void {
    this.flashes.push({
      x,
      y,
      radius,
      life: 0.16,
      maxLife: 0.16,
      color,
      spikes,
      rotation: Math.random() * Math.PI,
    });
  }

  private spawnCallout(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1
  ): void {
    if (this.demoMode) return;
    this.callouts.push({
      x,
      y,
      vy: 48,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
      scale,
    });
  }

  public exportMultiplayerState(sfxEvents: SfxEventItem[]): MultiplayerStateFrame {
    let replayProgress = 0;
    const isReplay = this.phase === 'KO_REPLAY' && this.replayFrames.length > 0;
    const rf = isReplay ? this.replayFrames[this.replayFrameIndex] : null;
    if (isReplay && this.replayFrames.length > 1) {
      const start = this.replayFrames[0].globalTime;
      const end = this.replayFrames[this.replayFrames.length - 1].globalTime;
      replayProgress = end > start ? clamp((this.replayPlaybackTime - start) / (end - start), 0, 1) : 1;
    }

    const p1State: FighterState = rf ? { ...this.p1, ...rf.p1 } : this.p1;
    const p2State: FighterState = rf ? { ...this.p2, ...rf.p2 } : this.p2;

    return {
      phase: this.phase,
      timerSeconds: this.timerSeconds,
      globalTime: rf ? rf.globalTime : this.globalTime,
      replayProgress,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      eventToast: this.eventToast,
      winner: this.winner,
      p1: p1State,
      p2: p2State,
      camera: { ...this.camera },
      particles: rf ? rf.particles : this.particles.slice(-140),
      shockwaves: rf ? rf.shockwaves : this.shockwaves,
      slashes: rf ? rf.slashes : this.slashes,
      flashes: rf ? rf.flashes : this.flashes,
      callouts: rf ? rf.callouts : this.callouts,
      sfxEvents,
    };
  }

  public applyMultiplayerState(frame: MultiplayerStateFrame): void {
    this.demoMode = false;
    this.mode = 'local';
    this.phase = frame.phase;
    this.timerSeconds = frame.timerSeconds;
    this.globalTime = frame.globalTime;
    this.syncedReplayProgress = frame.replayProgress;
    this.bannerText = frame.bannerText;
    this.bannerSubtext = frame.bannerSubtext;
    this.eventToast = frame.eventToast;
    this.winner = frame.winner;
    this.p1 = frame.p1;
    this.p2 = frame.p2;
    this.fighters = [this.p1, this.p2];
    this.camera = { ...frame.camera };
    if (!this.screenShakeEnabled) {
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }
    this.particles = frame.particles;
    this.shockwaves = frame.shockwaves;
    this.slashes = frame.slashes;
    this.flashes = frame.flashes;
    this.callouts = frame.callouts;

    for (const ev of frame.sfxEvents) {
      if (ev.name === 'victory') {
        audioEngine.playVictory(frame.winner === this.localYouSlot);
      } else {
        audioEngine.playSfxEvent(ev);
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    viewHeight: number,
    arenaImg: HTMLImageElement | null,
    arenaImgLoaded: boolean
  ): void {
    const isReplay = this.phase === 'KO_REPLAY' && this.replayFrames.length > 0;
    const replayFrame = isReplay ? this.replayFrames[this.replayFrameIndex] : null;
    const renderTime = replayFrame ? replayFrame.globalTime : this.globalTime;

    renderArenaBackground(
      ctx,
      arenaImg,
      arenaImgLoaded,
      this.camera,
      renderTime,
      viewWidth,
      viewHeight
    );

    const baseScale = viewHeight / VIRTUAL_HEIGHT;
    const totalScale = baseScale * this.camera.zoom;

    ctx.save();
    ctx.translate(viewWidth / 2 + this.camera.shakeX, viewHeight / 2 + this.camera.shakeY);
    ctx.scale(totalScale, totalScale);
    ctx.translate(-this.camera.x, -(VIRTUAL_HEIGHT / 2 + this.camera.y));

    const showYou = !this.demoMode;
    const youSlot = this.mode === 'local' ? this.localYouSlot : 'p1';
    if (isReplay && replayFrame) {
      const f1 = replayFrame.p1;
      const f2 = replayFrame.p2;
      if (f1.animState === 'DEFEAT' && f2.animState !== 'DEFEAT') {
        renderFighter2D(ctx, f1, FLOOR_VIRTUAL_Y, renderTime, showYou, youSlot);
        renderFighter2D(ctx, f2, FLOOR_VIRTUAL_Y, renderTime, showYou, youSlot);
      } else {
        renderFighter2D(ctx, f2, FLOOR_VIRTUAL_Y, renderTime, showYou, youSlot);
        renderFighter2D(ctx, f1, FLOOR_VIRTUAL_Y, renderTime, showYou, youSlot);
      }
    } else {
      const sortedFighters = [...this.fighters].sort((a, b) => {
        if (a.animState === 'DEFEAT' && b.animState !== 'DEFEAT') return -1;
        if (b.animState === 'DEFEAT' && a.animState !== 'DEFEAT') return 1;
        return a.y - b.y;
      });
      for (const f of sortedFighters) {
        renderFighter2D(ctx, f, FLOOR_VIRTUAL_Y, renderTime, showYou, youSlot);
      }
    }

    renderArenaVfx(
      ctx,
      replayFrame ? replayFrame.particles : this.particles,
      replayFrame ? replayFrame.shockwaves : this.shockwaves,
      replayFrame ? replayFrame.slashes : this.slashes,
      replayFrame ? replayFrame.flashes : this.flashes,
      replayFrame ? replayFrame.callouts : this.callouts,
      FLOOR_VIRTUAL_Y
    );

    ctx.restore();

    if (this.phase === 'KO_REPLAY') {
      renderCinematicReplayOverlay(ctx, viewWidth, viewHeight, 1);
    }
  }

  public getHudSnapshot(): HudSnapshot {
    let replayProgress = 0;
    if (this.phase === 'KO_REPLAY') {
      if (this.mode === 'local' && this.replayFrames.length === 0) {
        replayProgress = this.syncedReplayProgress;
      } else if (this.replayFrames.length > 1) {
        const start = this.replayFrames[0].globalTime;
        const end = this.replayFrames[this.replayFrames.length - 1].globalTime;
        replayProgress = end > start ? clamp((this.replayPlaybackTime - start) / (end - start), 0, 1) : 1;
      }
    }
    return {
      phase: this.phase,
      mode: this.mode,
      timerSeconds: Math.ceil(this.timerSeconds),
      replayProgress,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      eventToast: this.eventToast,
      winner: this.winner,
      p1: this.toHudData(this.p1),
      p2: this.toHudData(this.p2),
      ffaOpponents: this.mode === 'ffa' ? this.fighters.slice(1).map((f) => this.toHudData(f)) : undefined,
      practice: {
        enabled: this.mode === 'practice',
        dummyBehavior: this.dummyBehavior,
        instantCooldowns: this.instantCooldowns,
        comboHits: this.practiceComboHits,
        comboDamage: this.practiceComboDamage,
        lastHitDamage: this.practiceLastHit,
        bestComboHits: this.practiceBestComboHits,
        bestComboDamage: this.practiceBestComboDamage,
        totalDamage: this.practiceTotalDamage,
      },
    };
  }

  private toHudData(f: FighterState) {
    const def = CLASS_DEFINITIONS[f.fighterClass];
    return {
      fighterClass: f.fighterClass,
      name: def.name,
      title: def.title,
      hp: f.hp,
      trailHp: f.trailHp,
      maxHp: f.maxHp,
      shieldHp: f.shieldHp,
      maxShield: f.maxShield,
      shieldBroken: f.shieldBroken,
      shieldPermanentlyBroken: f.shieldPermanentlyBroken,
      animState: f.animState,
      stunRemaining: f.stunTimer,
      flooredRemaining: f.flooredTimer,
      enragedRemaining: f.enragedTimer,
      chargeRemaining: f.chargeTimer,
      treadmillSpeedRemaining: f.treadmillSpeedTimer,
      flow: f.flow,
      blackAuraRemaining: f.blackAuraTimer,
      brokenHandAbilities: [...f.brokenHandAbilities],
      brokenSkull: f.brokenSkull,
      daggerBleedRemaining: f.daggerBleedRemaining,
      specialReady:
        f.cooldowns.special <= 0 &&
        (f.fighterClass !== 'bone_breaker' || f.flow >= 100),
      cooldowns: { ...f.cooldowns },
      maxCooldowns: { ...f.maxCooldowns },
      stats: { ...f.stats },
    };
  }
}
