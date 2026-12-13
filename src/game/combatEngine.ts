import { audioEngine } from './audio';
import { getActiveLimbWorldPos, renderFighter2D } from './fighterRenderer';
import {
  ARENA_LEFT_BOUND,
  ARENA_RIGHT_BOUND,
  CLASS_DEFINITIONS,
  Camera2D,
  CombatCallout,
  Difficulty,
  FighterClass,
  FighterInput,
  FighterState,
  GRAVITY,
  HudSnapshot,
  ImpactFlash,
  MATCH_DURATION_SECONDS,
  MAX_HP,
  MatchPhase,
  STAGE_WIDTH,
  ShockwaveRing,
  SlashEffect,
  VfxParticle,
} from './types';
import { FLOOR_VIRTUAL_Y, VIRTUAL_HEIGHT, renderArenaBackground, renderArenaVfx } from './vfxRenderer';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createFighter(
  slot: 'p1' | 'p2',
  fighterClass: FighterClass,
  isAltPalette: boolean
): FighterState {
  const def = CLASS_DEFINITIONS[fighterClass];
  return {
    slot,
    fighterClass,
    isAltPalette,
    x: slot === 'p1' ? 520 : 920,
    y: 0,
    vx: 0,
    vy: 0,
    facing: slot === 'p1' ? 1 : -1,
    hp: MAX_HP,
    trailHp: MAX_HP,
    maxHp: MAX_HP,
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
      special: 0,
    },
    maxCooldowns: {
      normal: def.abilities[0].cooldown,
      ability1: def.abilities[1].cooldown,
      ability2: def.abilities[2].cooldown,
      ability3: def.abilities[3].cooldown,
      special: def.abilities[4].cooldown,
    },
    stunTimer: 0,
    enragedTimer: 0,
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
  public phase: MatchPhase = 'FIGHTING';
  public difficulty: Difficulty = 'normal';
  public timerSeconds = MATCH_DURATION_SECONDS;
  public bannerText: string | null = null;
  public bannerSubtext: string | null = null;
  public winner: 'p1' | 'p2' | 'draw' | null = null;
  public demoMode = true;

  private introTimer = 0;
  private globalTime = 0;
  private hitstopTimer = 0;
  private afterimageTick = 0;
  private screenShakeEnabled = true;

  private eventToast: { text: string; color: string; id: number } | null = null;
  private toastCounter = 0;
  private toastTimer = 0;
  private specialReadyAnnounced = { p1: true, p2: true };

  private particles: VfxParticle[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private slashes: SlashEffect[] = [];
  private flashes: ImpactFlash[] = [];
  private callouts: CombatCallout[] = [];

  private aiTimers = {
    p1: { react: 0.3, intent: 'idle' as 'approach' | 'retreat' | 'block' | 'idle' },
    p2: { react: 0.3, intent: 'idle' as 'approach' | 'retreat' | 'block' | 'idle' },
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
    this.p1 = createFighter('p1', 'boxer', false);
    this.p2 = createFighter('p2', 'karate', false);
  }

  public setScreenShake(enabled: boolean): void {
    this.screenShakeEnabled = enabled;
  }

  public startDemoMode(): void {
    this.demoMode = true;
    this.p1 = createFighter('p1', 'boxer', false);
    this.p2 = createFighter('p2', 'karate', false);
    this.phase = 'FIGHTING';
    this.difficulty = 'normal';
    this.timerSeconds = MATCH_DURATION_SECONDS;
    this.bannerText = null;
    this.bannerSubtext = null;
    this.winner = null;
    this.clearVfx();
  }

  public startMatch(
    p1Class: FighterClass,
    p2Class: FighterClass,
    difficulty: Difficulty
  ): void {
    this.demoMode = false;
    this.difficulty = difficulty;
    this.p1 = createFighter('p1', p1Class, false);
    this.p2 = createFighter('p2', p2Class, p1Class === p2Class);
    this.timerSeconds = MATCH_DURATION_SECONDS;
    this.phase = 'INTRO';
    this.introTimer = 1.45;
    this.bannerText = 'READY';
    this.bannerSubtext = `${CLASS_DEFINITIONS[p1Class].name.toUpperCase()} VS ${CLASS_DEFINITIONS[p2Class].name.toUpperCase()}`;
    this.winner = null;
    this.hitstopTimer = 0;
    this.specialReadyAnnounced = { p1: true, p2: true };
    this.eventToast = null;
    this.clearVfx();

    this.camera.x = STAGE_WIDTH / 2;
    this.camera.y = 0;
    this.camera.zoom = 1;
    this.camera.shakeIntensity = 0;
    this.camera.cinematicDim = 0;

    audioEngine.playRingBell();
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
    if (this.phase === 'FIGHTING') this.phase = 'PAUSED';
    else if (this.phase === 'PAUSED') this.phase = 'FIGHTING';
  }

  private pushToast(text: string, color: string): void {
    if (this.demoMode) return;
    this.toastCounter += 1;
    this.eventToast = { text, color, id: this.toastCounter };
    this.toastTimer = 2.1;
  }

  public step(dtRaw: number, p1Input: FighterInput): void {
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

    this.p1.trailHp = Math.max(this.p1.hp, this.p1.trailHp - dt * 65);
    this.p2.trailHp = Math.max(this.p2.hp, this.p2.trailHp - dt * 65);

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
      this.p1.facing = this.p2.x >= this.p1.x ? 1 : -1;
      this.p2.facing = this.p1.x >= this.p2.x ? 1 : -1;
      return;
    }

    if (this.phase === 'FINISHED') {
      this.stepFinishedPhysics(this.p1, dt);
      this.stepFinishedPhysics(this.p2, dt);
      return;
    }

    // Active FIGHTING loop
    if (!this.demoMode) {
      this.timerSeconds = Math.max(0, this.timerSeconds - dt);
      if (this.timerSeconds <= 0) {
        this.finishMatchByTime();
        return;
      }
    } else {
      // Keep demo fighters topped up so background showcase never ends
      if (this.p1.hp < 80) this.p1.hp = MAX_HP;
      if (this.p2.hp < 80) this.p2.hp = MAX_HP;
    }

    const activeP1Input = this.demoMode
      ? this.computeAiInput(this.p1, this.p2, 'normal', dt)
      : p1Input;
    const p2Input = this.computeAiInput(this.p2, this.p1, this.difficulty, dt);

    // Handle active Knockout Cinematic orchestration if running
    if (this.p1.knockoutCinematic.active || this.p2.knockoutCinematic.active) {
      this.stepKnockoutCinematic(dt);
      return;
    }

    this.stepFighter(this.p1, this.p2, activeP1Input, dt);
    this.stepFighter(this.p2, this.p1, p2Input, dt);

    this.resolvePushbox();
    this.evaluateCombatHits(this.p1, this.p2);
    this.evaluateCombatHits(this.p2, this.p1);

    // Notify player when Special becomes ready after cooldown
    if (!this.demoMode) {
      if (this.p1.cooldowns.special <= 0 && !this.specialReadyAnnounced.p1) {
        this.specialReadyAnnounced.p1 = true;
        this.pushToast(
          `${CLASS_DEFINITIONS[this.p1.fighterClass].abilities[4].name.toUpperCase()} READY! [4]`,
          '#F59E0B'
        );
      } else if (this.p1.cooldowns.special > 0) {
        this.specialReadyAnnounced.p1 = false;
      }
    }

    if (!this.demoMode && !this.p1.knockoutCinematic.active && !this.p2.knockoutCinematic.active) {
      if (this.p1.hp <= 0 || this.p2.hp <= 0) {
        this.finishMatchByKo();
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
    f.cooldowns.ability2 = Math.max(0, f.cooldowns.ability2 - dt);
    f.cooldowns.ability3 = Math.max(0, f.cooldowns.ability3 - dt);
    f.cooldowns.special = Math.max(0, f.cooldowns.special - dt);

    f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    f.counterTimingWindow = Math.max(0, f.counterTimingWindow - dt);
    f.stateTime += dt;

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

    // Stun countdown
    if (f.animState === 'STUNNED') {
      f.stunTimer = Math.max(0, f.stunTimer - dt);
      f.vx *= Math.pow(0.005, dt);
      this.applyGravityAndBounds(f, dt);
      if (f.stunTimer <= 0) {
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
      f.animState = isGrounded ? 'IDLE' : 'JUMP';
      f.stateTime = 0;
      f.stateDuration = 0;
    }

    const animSpeed = f.enragedTimer > 0 ? 1.45 : 1.0;
    const moveMult = f.enragedTimer > 0 ? 2.0 : 1.0; // Enragement 2x movement speed!

    if (isActionable) {
      // 1. Special Ability (4)
      if (input.special && f.cooldowns.special <= 0 && isGrounded) {
        this.triggerSpecial(f, opp);
      }
      // 2. Ability 3: Timed Counter (3)
      else if (input.ability3 && f.cooldowns.ability3 <= 0 && isGrounded) {
        f.cooldowns.ability3 = f.maxCooldowns.ability3;
        f.animState = 'ABILITY_3_STANCE';
        f.stateTime = 0;
        f.stateDuration = 0.42;
        f.counterTimingWindow = 0.38;
        f.vx = 0;
        audioEngine.playWhoosh(1.35);
      }
      // 3. Ability 2 (2)
      else if (input.ability2 && f.cooldowns.ability2 <= 0 && isGrounded) {
        f.cooldowns.ability2 = f.maxCooldowns.ability2;
        f.animState = 'ABILITY_2';
        f.stateTime = 0;
        f.stateDuration = (f.fighterClass === 'boxer' ? 0.66 : 0.42) / animSpeed;
        f.hitsDeliveredInMove = 0;
        f.vx = f.facing * (f.fighterClass === 'boxer' ? 130 : 210);
        const abName = def.abilities[2].name.toUpperCase();
        if (f.slot === 'p1') this.pushToast(`${abName}!`, def.accentHex);
        audioEngine.playWhoosh(1.1);
      }
      // 4. Ability 1 (1)
      else if (input.ability1 && f.cooldowns.ability1 <= 0 && isGrounded) {
        f.cooldowns.ability1 = f.maxCooldowns.ability1;
        f.animState = 'ABILITY_1';
        f.stateTime = 0;
        f.stateDuration = (f.fighterClass === 'boxer' ? 0.42 : 0.48) / animSpeed;
        f.hitsDeliveredInMove = 0;
        f.vx = f.facing * 165;
        const abName = def.abilities[1].name.toUpperCase();
        if (f.slot === 'p1') this.pushToast(`${abName}!`, def.accentHex);
        audioEngine.playWhoosh(0.92);
      }
      // 5. Normal Attack (Left Mouse Click)
      else if (input.normalAttack && f.cooldowns.normal <= 0) {
        f.cooldowns.normal = f.maxCooldowns.normal / animSpeed;
        f.animState = 'NORMAL_ATTACK';
        f.stateTime = 0;
        f.stateDuration = (f.fighterClass === 'boxer' ? 0.3 : 0.32) / animSpeed;
        f.subStep += 1;
        f.hitsDeliveredInMove = 0;
        if (isGrounded) f.vx = f.facing * 75;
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
      // 7. Block (E or Down Arrow)
      else if (input.block && isGrounded) {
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
      if (isGrounded && f.animState !== 'DODGE') {
        f.vx *= Math.pow(0.004, dt);
      }
    }

    this.applyGravityAndBounds(f, dt);
    this.recordTrails(f, dt);
    this.fadeTrails(f, dt);
  }

  private applyGravityAndBounds(f: FighterState, dt: number): void {
    f.x += f.vx * dt;
    if (f.y > 0 || f.vy !== 0) {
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
    }
  }

  private resolvePushbox(): void {
    if (this.p1.animState === 'DODGE' || this.p2.animState === 'DODGE') return;
    if (Math.abs(this.p1.y - this.p2.y) > 85) return;
    const minSpacing = 64;
    const dx = this.p2.x - this.p1.x;
    const absDx = Math.abs(dx);
    if (absDx < minSpacing) {
      const push = (minSpacing - absDx) * 0.5;
      const dir = dx >= 0 ? 1 : -1;
      this.p1.x = clamp(this.p1.x - dir * push, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
      this.p2.x = clamp(this.p2.x + dir * push, ARENA_LEFT_BOUND, ARENA_RIGHT_BOUND);
    }
  }

  private evaluateCombatHits(attacker: FighterState, defender: FighterState): void {
    const isAttacking =
      attacker.animState === 'NORMAL_ATTACK' ||
      attacker.animState === 'ABILITY_1' ||
      attacker.animState === 'ABILITY_2' ||
      attacker.animState === 'ABILITY_3_EXECUTE' ||
      (attacker.animState === 'SPECIAL' && attacker.fighterClass === 'boxer');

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

    if (attacker.animState === 'NORMAL_ATTACK') {
      activeNow = progress >= 0.26 && progress <= 0.62 && attacker.hitsDeliveredInMove === 0;
      reach = attacker.fighterClass === 'karate' && attacker.subStep % 2 === 1 ? 120 : 104;
      baseDamage = attacker.fighterClass === 'boxer' ? 10 : 6;
      knockbackX = 175;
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
      // Boxer Knockout: 50 HP + dramatic 4-phase ring-out cinematic
      activeNow = progress >= 0.26 && progress <= 0.68 && attacker.hitsDeliveredInMove === 0;
      reach = 142;
      baseDamage = 50;
      isBlockable = false;
      isHeavy = true;
    }

    if (!activeNow) return;

    // Range & height overlap check
    const hitLeft = attacker.facing === 1 ? attacker.x + 6 : attacker.x - reach;
    const hitRight = attacker.facing === 1 ? attacker.x + reach : attacker.x - 6;
    const hitBottom = attacker.y + 30;
    const hitTop = attacker.y + 138;

    const defHalfW = 30;
    const defHeight = defender.animState === 'CROUCH' ? 88 : 138;
    const overlapsX = hitLeft <= defender.x + defHalfW && hitRight >= defender.x - defHalfW;
    const overlapsY = hitBottom <= defender.y + defHeight && hitTop >= defender.y;

    if (!overlapsX || !overlapsY) return;

    // Register this hit index so it can NEVER trigger twice!
    attacker.hitsDeliveredInMove += 1;

    const impactX = (Math.max(hitLeft, defender.x - defHalfW) + Math.min(hitRight, defender.x + defHalfW)) * 0.5;
    const impactY = defender.y + 88;

    // 1. Check Timed Counter Window (Ability 3)!
    if (
      defender.animState === 'ABILITY_3_STANCE' &&
      defender.counterTimingWindow > 0 &&
      attacker.animState !== 'SPECIAL' &&
      attacker.animState !== 'ABILITY_3_EXECUTE'
    ) {
      this.triggerSuccessfulCounter(defender, attacker, impactX, impactY);
      return;
    }

    // 2. Check Blocking (E / Down Arrow)
    const isBlocking =
      defender.animState === 'BLOCK' && defender.facing !== attacker.facing;
    if (isBlocking && isBlockable) {
      defender.stats.attacksBlocked += 1;
      const mult = attacker.enragedTimer > 0 ? 3 : 1;
      const chip = Math.round(baseDamage * mult * blockDamageRatio);
      if (chip > 0) {
        defender.hp = Math.max(0, defender.hp - chip);
        attacker.stats.damageDealt += chip;
      }
      defender.vx = attacker.facing * Math.max(120, knockbackX * 0.55);
      this.spawnFlash(impactX, impactY, 32, '#CBD5E1', 6);
      this.spawnSparks(impactX, impactY, attacker.facing, 7, '#E2E8F0');
      this.spawnCallout(defender.x, 146, chip > 0 ? `CHIP -${chip}` : 'BLOCKED', '#94A3B8', 0.95);
      this.hitstopTimer = 0.035;
      audioEngine.playBlock();
      return;
    }

    // 3. Apply Enragement 3x multiplier cleanly
    const damageMult = attacker.enragedTimer > 0 ? 3 : 1;
    const finalDamage = baseDamage * damageMult;

    // Clamp HP cleanly to [0, MAX_HP] — never negative!
    const actualDamage = Math.min(defender.hp, finalDamage);
    defender.hp = Math.max(0, defender.hp - finalDamage);
    attacker.stats.damageDealt += actualDamage;
    if (attacker.animState !== 'NORMAL_ATTACK') {
      attacker.stats.abilitiesLanded += 1;
    }

    // 4. Special Case: Boxer's KNOCKOUT Cinematic Sequence!
    if (attacker.animState === 'SPECIAL' && attacker.fighterClass === 'boxer') {
      this.beginKnockoutCinematic(attacker, defender, impactX, impactY);
      return;
    }

    defender.hitFlashTimer = 0.11;
    defender.vx = attacker.facing * knockbackX;
    if (knockbackY > 0) {
      defender.vy = knockbackY;
      defender.y = Math.max(defender.y, 4);
    }

    // Apply stun if applicable (1s for Boxer Barrage final hit, 2s for Karate Kick)
    if (stunDuration > 0 && defender.hp > 0) {
      defender.animState = 'STUNNED';
      defender.stunTimer = stunDuration;
      defender.stateTime = 0;
      defender.stateDuration = stunDuration;
      this.spawnCallout(defender.x, 165, `STUNNED ${stunDuration.toFixed(0)}s!`, '#FACC15', 1.25);
      this.pushToast(`Opponent Stunned (${stunDuration.toFixed(0)}s)`, '#FACC15');
      audioEngine.playStun();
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
    const attacker = this.p1.knockoutCinematic.role === 'attacker' ? this.p1 : this.p2;
    const victim = attacker === this.p1 ? this.p2 : this.p1;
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
        victim.animState = victim.hp <= 0 ? 'DEFEAT' : 'STUNNED';
        victim.stunTimer = victim.hp <= 0 ? 0 : 0.9;
        victim.stateTime = 0;
        victim.stateDuration = victim.hp <= 0 ? 2.5 : 0.9;

        if (!this.demoMode && victim.hp <= 0) {
          this.finishMatchByKo();
        }
      }
    }

    this.recordTrails(attacker, dt);
    this.recordTrails(victim, dt);
    this.fadeTrails(attacker, dt);
    this.fadeTrails(victim, dt);
  }

  private finishMatchByKo(): void {
    this.phase = 'FINISHED';
    this.triggerShake(16);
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

  private finishMatchByTime(): void {
    this.phase = 'FINISHED';
    this.bannerText = 'TIME OVER';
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
        if (r < cfg.counterProb && ai.cooldowns.ability3 <= 0) {
          input.ability3 = true;
          return input;
        } else if (r < cfg.counterProb + cfg.dodgeProb) {
          input.dodge = true;
          return input;
        } else if (r < cfg.counterProb + cfg.dodgeProb + cfg.blockProb) {
          mem.intent = 'block';
        }
      } else if (Math.random() < cfg.mistakeProb) {
        // Easy bot makes frequent spacing/idle mistakes
        mem.intent = Math.random() < 0.5 ? 'idle' : 'retreat';
      } else if (dist > 118) {
        // Activate Karate Enragement while closing distance
        if (
          ai.fighterClass === 'karate' &&
          ai.cooldowns.special <= 0 &&
          ai.enragedTimer <= 0 &&
          dist < 320 &&
          Math.random() < cfg.abilityProb
        ) {
          input.special = true;
          return input;
        }
        mem.intent = 'approach';
        if (dist > 240 && Math.random() < (diff === 'hard' ? 0.16 : 0.06)) {
          input.jump = true;
        }
      } else {
        // In fighting range: obey real cooldowns!
        if (ai.cooldowns.special <= 0 && Math.random() < cfg.abilityProb * 0.85) {
          input.special = true;
          return input;
        }
        if (ai.cooldowns.ability2 <= 0 && Math.random() < cfg.abilityProb) {
          input.ability2 = true;
          return input;
        }
        if (ai.cooldowns.ability1 <= 0 && Math.random() < cfg.abilityProb) {
          input.ability1 = true;
          return input;
        }
        if (ai.cooldowns.normal <= 0 && Math.random() < (diff === 'easy' ? 0.45 : 0.82)) {
          input.normalAttack = true;
          mem.intent = 'idle';
          return input;
        }
        mem.intent = Math.random() < 0.45 ? 'retreat' : 'block';
      }
    }

    if (mem.intent === 'approach') {
      if (targetLeft) input.left = true;
      else input.right = true;
    } else if (mem.intent === 'retreat') {
      if (targetLeft) input.right = true;
      else input.left = true;
    } else if (mem.intent === 'block') {
      input.block = true;
    }

    return input;
  }

  private recordTrails(f: FighterState, dt: number): void {
    if (f.animState === 'DODGE' || f.knockoutCinematic.active || f.enragedTimer > 0) {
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
          alpha: f.animState === 'DODGE' ? 0.45 : 0.3,
          tint:
            f.enragedTimer > 0
              ? '#EF4444'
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
      (f.animState === 'SPECIAL' && f.fighterClass === 'boxer');

    if (activeSwing) {
      const isKick =
        (f.fighterClass === 'karate' &&
          (f.animState === 'ABILITY_1' ||
            f.animState === 'ABILITY_3_EXECUTE' ||
            (f.animState === 'NORMAL_ATTACK' && f.subStep % 2 === 1)));
      const tip = getActiveLimbWorldPos(f, this.globalTime, isKick);
      const isKnife = f.fighterClass === 'karate' && f.animState === 'ABILITY_2';
      f.limbTrail.push({
        x: tip.x,
        y: tip.y,
        alpha: 0.92,
        color:
          f.enragedTimer > 0
            ? '#EF4444'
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
    const p1x = clamp(this.p1.x, ARENA_LEFT_BOUND - 100, ARENA_RIGHT_BOUND + 100);
    const p2x = clamp(this.p2.x, ARENA_LEFT_BOUND - 100, ARENA_RIGHT_BOUND + 100);
    const midX = (p1x + p2x) * 0.5;
    const span = Math.abs(p1x - p2x);

    // Fixed side-view 2D camera keeping both fighters cleanly visible
    const targetZoom = clamp(1.13 - span / 2100, 0.92, 1.1);
    const targetX = clamp(midX, STAGE_WIDTH / 2 - 140, STAGE_WIDTH / 2 + 140);
    const maxY = Math.max(this.p1.y, this.p2.y);
    const targetY = clamp(maxY * 0.18, 0, 60);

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

  public render(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    viewHeight: number,
    arenaImg: HTMLImageElement | null,
    arenaImgLoaded: boolean
  ): void {
    renderArenaBackground(
      ctx,
      arenaImg,
      arenaImgLoaded,
      this.camera,
      this.globalTime,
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
    if (this.p1.animState === 'DEFEAT' && this.p2.animState !== 'DEFEAT') {
      renderFighter2D(ctx, this.p1, FLOOR_VIRTUAL_Y, this.globalTime, showYou);
      renderFighter2D(ctx, this.p2, FLOOR_VIRTUAL_Y, this.globalTime, showYou);
    } else {
      renderFighter2D(ctx, this.p2, FLOOR_VIRTUAL_Y, this.globalTime, showYou);
      renderFighter2D(ctx, this.p1, FLOOR_VIRTUAL_Y, this.globalTime, showYou);
    }

    renderArenaVfx(
      ctx,
      this.particles,
      this.shockwaves,
      this.slashes,
      this.flashes,
      this.callouts,
      FLOOR_VIRTUAL_Y
    );

    ctx.restore();
  }

  public getHudSnapshot(): HudSnapshot {
    return {
      phase: this.phase,
      timerSeconds: Math.ceil(this.timerSeconds),
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      eventToast: this.eventToast,
      winner: this.winner,
      p1: this.toHudData(this.p1),
      p2: this.toHudData(this.p2),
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
      animState: f.animState,
      stunRemaining: f.stunTimer,
      enragedRemaining: f.enragedTimer,
      specialReady: f.cooldowns.special <= 0,
      cooldowns: { ...f.cooldowns },
      maxCooldowns: { ...f.maxCooldowns },
      stats: { ...f.stats },
    };
  }
}
