export type FighterClass = 'boxer' | 'karate' | 'wrestler' | 'bone_breaker' | 'sky_assassin' | 'momentumist';

export type Difficulty = 'easy' | 'normal' | 'hard';

export type GameMode = 'versus' | 'practice' | 'ffa' | 'local';

export type DummyBehavior = 'idle' | 'blocking' | 'attacking';

export type ScreenView = 'MAIN_MENU' | 'HOW_TO_PLAY' | 'SETTINGS' | 'SETUP' | 'COMBAT';

export type MatchPhase = 'INTRO' | 'FIGHTING' | 'PAUSED' | 'KO_REPLAY' | 'FINISHED';

export type AnimState =
  | 'IDLE'
  | 'WALK_FORWARD'
  | 'WALK_BACKWARD'
  | 'JUMP'
  | 'CROUCH'
  | 'BLOCK'
  | 'NORMAL_ATTACK'
  | 'ABILITY_1'
  | 'ABILITY_2'
  | 'ABILITY_3_STANCE'
  | 'ABILITY_3_EXECUTE'
  | 'SPECIAL'
  | 'DODGE'
  | 'HIT'
  | 'STUNNED'
  | 'VICTORY'
  | 'DEFEAT';

export type AbilitySlot = 'normal' | 'ability1' | 'ability2' | 'ability3' | 'special';

export interface AbilityMetadata {
  slot: AbilitySlot;
  keyLabel: string;
  name: string;
  cooldown: number;
  damageText: string;
  effectBadge?: string;
  description: string;
}

export interface ClassDefinition {
  id: FighterClass;
  name: string;
  title: string;
  styleSummary: string;
  accentHex: string;
  portraitUrl: string;
  walkSpeed: number;
  backSpeed: number;
  jumpVelocity: number;
  abilities: AbilityMetadata[];
}

export const ARENA_BG_URL = '/src/assets/images/boxing_arena_stage_1797169047428.jpg';

export const MAX_HP = 250;
export const MAX_SHIELD = 100;
export const SHIELD_DECAY_PER_SEC = 20; // 5 seconds from full shield to break
export const SHIELD_REPAIR_PER_SEC = 5; // 20 seconds total to fully repair
export const STAGE_WIDTH = 1440;
export const ARENA_LEFT_BOUND = 230;
export const ARENA_RIGHT_BOUND = 1210;
export const GRAVITY = 2150;
export const MATCH_DURATION_SECONDS = 180;
export const FFA_MATCH_DURATION_SECONDS = 300;

export const CLASS_DEFINITIONS: Record<FighterClass, ClassDefinition> = {
  boxer: {
    id: 'boxer',
    name: 'Boxer',
    title: 'Heavyweight Brawler',
    styleSummary: 'Fast punches, stun barrages, timed 3-hit counters, and ring-out knockouts.',
    accentHex: '#EF4444',
    portraitUrl: '/src/assets/images/class_boxer_art_1797169046154.jpg',
    walkSpeed: 315,
    backSpeed: 255,
    jumpVelocity: 690,
    abilities: [
      {
        slot: 'normal',
        keyLabel: 'Q',
        name: 'Quick Punch',
        cooldown: 0.36,
        damageText: '10 HP',
        effectBadge: '0.5s Stun',
        description: 'Fast boxing jab/cross with 0.5s stun. Every 4th hit deals +4 damage and throws rival half the arena away.',
      },
      {
        slot: 'ability1',
        keyLabel: '1',
        name: 'Left Hook',
        cooldown: 10,
        damageText: '15 HP',
        description: 'Rapid, heavy rotating left hook with crisp impact shock.',
      },
      {
        slot: 'ability2',
        keyLabel: '2',
        name: 'Boxer Barrage',
        cooldown: 15,
        damageText: '21 HP',
        effectBadge: '1s Stun',
        description: 'Three rapid successive punches finishing with a 1-second stun.',
      },
      {
        slot: 'ability3',
        keyLabel: '3',
        name: 'Punching Counter',
        cooldown: 25,
        damageText: '30 HP',
        effectBadge: 'Timed',
        description: 'Time against an incoming strike to dodge and land Left Hook, Right Hook, Uppercut.',
      },
      {
        slot: 'special',
        keyLabel: '4',
        name: 'Knockout',
        cooldown: 45,
        damageText: '80 HP',
        effectBadge: 'Broken Skull',
        description: 'Shockwave left hook launches opponent out of the ring into a brutal uppercut return, inflicting Broken Skull.',
      },
    ],
  },
  karate: {
    id: 'karate',
    name: 'Karate',
    title: 'Shotokan Striker',
    styleSummary: 'Long-range stun kicks, slicing knife-hand strikes, precise counters, and Enragement.',
    accentHex: '#10B981',
    portraitUrl: '/src/assets/images/class_karate_art_1797169047036.jpg',
    walkSpeed: 335,
    backSpeed: 280,
    jumpVelocity: 735,
    abilities: [
      {
        slot: 'normal',
        keyLabel: 'Q',
        name: 'Karate Strike',
        cooldown: 0.34,
        damageText: '6 HP',
        effectBadge: '0.5s Stun',
        description: 'Crisp martial arts palm punch or snap kick with 0.5s stun. Every 4th hit deals +4 damage and throws rival half the arena away.',
      },
      {
        slot: 'ability1',
        keyLabel: '1',
        name: 'Karate Kick',
        cooldown: 12,
        damageText: '10 HP',
        effectBadge: '2s Stun',
        description: 'Powerful forward kick that stuns the opponent for 2 seconds.',
      },
      {
        slot: 'ability2',
        keyLabel: '2',
        name: 'Knife Strike',
        cooldown: 10,
        damageText: '20 HP',
        description: 'Fast slicing knife-hand strike with a vivid motion trail.',
      },
      {
        slot: 'ability3',
        keyLabel: '3',
        name: 'Counter Kick',
        cooldown: 20,
        damageText: '15 HP',
        effectBadge: 'Timed',
        description: 'Time against an incoming strike to evade and deliver a sharp counter-kick.',
      },
      {
        slot: 'special',
        keyLabel: '4',
        name: 'Enragement',
        cooldown: 90,
        damageText: '3x Damage',
        effectBadge: '10s Aura',
        description: '3x damage on attacks & abilities, 2x movement speed, faster attacks, glowing 2D aura.',
      },
    ],
  },
  wrestler: {
    id: 'wrestler',
    name: 'Wrestler',
    title: 'Heavyweight Grappler',
    styleSummary: 'Blue powerhouse grappler with 5s floor slams, headlocks, tornado launches, and Final Execution.',
    accentHex: '#3B82F6',
    portraitUrl: '/src/assets/images/class_wrestler_art_1797173451016.jpg',
    walkSpeed: 295,
    backSpeed: 245,
    jumpVelocity: 675,
    abilities: [
      {
        slot: 'normal',
        keyLabel: 'Q',
        name: 'Quick Punch',
        cooldown: 0.36,
        damageText: '2 HP',
        effectBadge: '0.5s Stun',
        description: 'Fast grappling jab with 0.5s stun. Every 4th hit deals +4 damage and throws rival half the arena away.',
      },
      {
        slot: 'ability1',
        keyLabel: '1',
        name: 'Flooring Skydive',
        cooldown: 10,
        damageText: '20 HP',
        effectBadge: '5s Floor Stun',
        description: 'Grab and slam opponent horizontally onto the floor, stunning them for 5 seconds.',
      },
      {
        slot: 'ability2',
        keyLabel: '2',
        name: 'Hypnotising Headlock',
        cooldown: 15,
        damageText: '10 HP',
        effectBadge: '3s+2s Stun',
        description: 'Hold in a 3s headlock, then hurl across the arena for a 2s stun.',
      },
      {
        slot: 'ability3',
        keyLabel: '3',
        name: 'Hold Off',
        cooldown: 15,
        damageText: '25 HP',
        effectBadge: '2s Stun',
        description: 'Hold head 2s, tornado-spin, launch out of ring, and crash down with a groundslam.',
      },
      {
        slot: 'special',
        keyLabel: '4',
        name: 'Final Execution',
        cooldown: 30,
        damageText: '100 HP',
        effectBadge: 'Floored Only',
        description: 'Only while opponent is floored: 5 punches, throw, midair teleport barrage, slam, and axe kick.',
      },
    ],
  },
  bone_breaker: {
    id: 'bone_breaker',
    name: 'Bone Breaker',
    title: 'Shadow Breaker',
    styleSummary:
      'Black stickman with white eyes. Builds Flow for speed & Sinister Judgement while crippling limbs and skulls.',
    accentHex: '#94A3B8',
    portraitUrl: '/src/assets/images/class_bone_breaker_art_1797176966399.jpg',
    walkSpeed: 310,
    backSpeed: 260,
    jumpVelocity: 700,
    abilities: [
      {
        slot: 'normal',
        keyLabel: 'Q',
        name: 'Quick Punch',
        cooldown: 0.35,
        damageText: '4 HP',
        effectBadge: '0.5s Stun',
        description: 'Fast shadow strike with 0.5s stun. Every 4th hit deals +4 damage and throws rival half the arena away.',
      },
      {
        slot: 'ability1',
        keyLabel: '1',
        name: 'Neck Hold',
        cooldown: 10,
        damageText: '15 HP',
        effectBadge: '1s Stun · -25% Flow',
        description: 'Grab opponent by the head and slam them into the ground for a 1-second stun.',
      },
      {
        slot: 'ability2',
        keyLabel: '2',
        name: 'Hand Break',
        cooldown: 7,
        damageText: '23 HP',
        effectBadge: 'Breaks Hand · -25% Flow',
        description: 'Zoom in, twist opponent hand to permanently disable a random ability for the round, then push them away.',
      },
      {
        slot: 'ability3',
        keyLabel: '3',
        name: 'Flow',
        cooldown: 2,
        damageText: '+30% Flow',
        effectBadge: 'i-Frames · 2s Aura',
        description: 'Starts at 50% Flow; abilities cost 25%. Adds +30% Flow, speed scaling, 2s black aura & i-frames.',
      },
      {
        slot: 'special',
        keyLabel: '4',
        name: 'Sinister Judgement',
        cooldown: 40,
        damageText: '115 HP',
        effectBadge: '100% Flow · 10s Stun',
        description: '100% Flow: face punch, ricochet, catch & jump through roof into clouds, zoom-out slam (Broken Skull + 10s stun).',
      },
    ],
  },
  sky_assassin: {
    id: 'sky_assassin',
    name: 'Sky Assassin',
    title: 'Aerial Phantom',
    styleSummary:
      'Deep purple stickman with black eyes. Masters sky teleports, double-range dashes, dive punches (10-100 DMG), and Sneakish Dagger.',
    accentHex: '#9333EA',
    portraitUrl: '/src/assets/images/class_sky_assassin_art_1797188283830.jpg',
    walkSpeed: 340,
    backSpeed: 290,
    jumpVelocity: 740,
    abilities: [
      {
        slot: 'normal',
        keyLabel: 'Q',
        name: 'Quick Punch',
        cooldown: 0.34,
        damageText: '10-100 HP',
        effectBadge: 'Height · 0.5s Stun',
        description: 'Deals 10-100 damage based on height (dives when airborne). 0.5s stun; every 4th hit adds +4 DMG & throws.',
      },
      {
        slot: 'ability1',
        keyLabel: '1',
        name: 'Aerial',
        cooldown: 4,
        damageText: '0 HP',
        effectBadge: 'Sky Launch · Push',
        description: 'Jump high into the sky while pushing nearby enemies away. Deals no damage.',
      },
      {
        slot: 'ability2',
        keyLabel: '2',
        name: 'Extremial Dash',
        cooldown: 0.3,
        damageText: '0 HP',
        effectBadge: '2x Dash Range',
        description: 'Super dash with twice the range of a normal dash on ground or midair. Deals no damage.',
      },
      {
        slot: 'ability3',
        keyLabel: '3',
        name: 'Sky Teleport',
        cooldown: 5,
        damageText: '0 HP',
        effectBadge: 'High Teleport',
        description: 'Instantly teleports super high into midair to set up devastating dive punches.',
      },
      {
        slot: 'special',
        keyLabel: '4',
        name: 'Sneakish Dagger',
        cooldown: 45,
        damageText: '5/s (100 Cap)',
        effectBadge: 'Instant Bleed',
        description: 'Throws an instant dagger to the opponent dealing 5 damage every 1 second, capped at 100 total damage.',
      },
    ],
  },
  momentumist: {
    id: 'momentumist',
    name: 'Momentumist',
    title: 'Kinetic Vanguard',
    styleSummary:
      'Blue-black gradient stickman with white eyes. Converts raw speed into devastating punches, resettable dashes, treadmill beatdowns, and lunar slams.',
    accentHex: '#2563EB',
    portraitUrl: '/src/assets/images/class_momentumist_art_1797282768346.jpg',
    walkSpeed: 345,
    backSpeed: 290,
    jumpVelocity: 720,
    abilities: [
      {
        slot: 'normal',
        keyLabel: 'Q',
        name: 'Quick Punch',
        cooldown: 0.34,
        damageText: '4-8 HP',
        effectBadge: 'Speed · 0.5s Stun',
        description: 'Deals 4-8 damage scaling with speed + 0.5s stun. Every 4th hit adds +4 DMG and throws rival away.',
      },
      {
        slot: 'ability1',
        keyLabel: '1',
        name: 'Charge',
        cooldown: 10,
        damageText: '2x Speed',
        effectBadge: '5s Aura',
        description: 'Surrounds yourself in a dark bluish-blackish aura and grants 2x speed for 5 seconds.',
      },
      {
        slot: 'ability2',
        keyLabel: '2',
        name: 'Momentumal Dash',
        cooldown: 5,
        damageText: '10-20 HP',
        effectBadge: '1s Stun · 3x Reset',
        description: '2x-range super dash. Hitting an enemy stuns for 1s, deals 10-20 speed-scaled DMG, and resets CD to 0.5s (max 3 resets before 5s CD).',
      },
      {
        slot: 'ability3',
        keyLabel: '3',
        name: 'Human Treadmill',
        cooldown: 20,
        damageText: '36 HP',
        effectBadge: '2s Stun · 3x Speed',
        description: '2 punches, uppercut, axe kick to floor, 3s zoom treadmill run, then throws across arena + 3x speed boost.',
      },
      {
        slot: 'special',
        keyLabel: '4',
        name: 'Obliteration Ram',
        cooldown: 50,
        damageText: '130 HP',
        effectBadge: 'Cinematic',
        description: 'Steps back & zooms in, surges at 6x speed, sends first enemy across arena, launches to the moon, and axe kicks down.',
      },
    ],
  },
};

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  subtitle: string;
  bullets: string[];
}

export const DIFFICULTY_CONFIGS: DifficultyConfig[] = [
  {
    id: 'easy',
    label: 'Easy Bot',
    subtitle: 'Suitable for Beginners',
    bullets: [
      'Slow reactions and telegraphed approaches',
      'Rarely uses abilities or combos',
      'Frequently leaves openings and seldom blocks',
    ],
  },
  {
    id: 'normal',
    label: 'Normal Bot',
    subtitle: 'Balanced Challenge',
    bullets: [
      'Moderate reaction speed and spacing',
      'Uses abilities strategically when in range',
      'Blocks occasionally and attempts counters',
    ],
  },
  {
    id: 'hard',
    label: 'Hard Bot',
    subtitle: 'Competitive Fighter',
    bullets: [
      'Fast reactions and tight spacing control',
      'Blocks frequently and actively hunts counters',
      'Chains normal strikes with abilities and specials',
    ],
  },
];

export interface AudioSettings {
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
  screenShake: boolean;
}

export interface AfterimageGhost {
  x: number;
  y: number;
  facing: 1 | -1;
  state: AnimState;
  stateTime: number;
  stateDuration: number;
  subStep: number;
  alpha: number;
  tint: string;
}

export interface TrailPoint {
  x: number;
  y: number;
  alpha: number;
  color: string;
  width: number;
}

export interface KnockoutCinematic {
  active: boolean;
  role: 'attacker' | 'victim';
  phase:
    | 'HOOK_LAUNCH'
    | 'OUTSIDE_RING'
    | 'UPPERCUT_INTERCEPT'
    | 'RETURN_DROP'
    | 'RING_LANDING';
  timer: number;
  originX: number;
  outX: number;
  returnX: number;
  spinAngle: number;
}

export type GrappleKind =
  | 'SKYDIVE'
  | 'HEADLOCK'
  | 'HOLD_OFF'
  | 'EXECUTION'
  | 'NECK_HOLD'
  | 'HAND_BREAK'
  | 'SINISTER_JUDGEMENT'
  | 'HUMAN_TREADMILL'
  | 'OBLITERATION_RAM';

export interface GrappleCinematic {
  active: boolean;
  kind: GrappleKind;
  role: 'attacker' | 'victim';
  phase: string;
  timer: number;
  phaseDuration: number;
  originX: number;
  targetX: number;
  dir: 1 | -1;
  spinAngle: number;
  subHits: number;
}

export interface FighterState {
  slot: 'p1' | 'p2' | 'p3' | 'p4';
  fighterClass: FighterClass;
  isAltPalette: boolean;
  teamId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  trailHp: number;
  maxHp: number;
  shieldHp: number;
  maxShield: number;
  shieldBroken: boolean;
  shieldPermanentlyBroken: boolean;
  animState: AnimState;
  stateTime: number;
  stateDuration: number;
  subStep: number; // tracks multi-hit phase (e.g. Barrage 1..3, Counter 1..3, normal toggle)
  hitsDeliveredInMove: number;
  cooldowns: {
    normal: number;
    ability1: number;
    ability2: number;
    ability3: number;
    special: number;
  };
  maxCooldowns: {
    normal: number;
    ability1: number;
    ability2: number;
    ability3: number;
    special: number;
  };
  stunTimer: number;
  stunFromQuickPunch: boolean;
  quickPunchCount: number;
  flooredTimer: number;
  enragedTimer: number;
  chargeTimer: number;
  treadmillSpeedTimer: number;
  momentumSpeed: number;
  momentumDashResets: number;
  flow: number;
  blackAuraTimer: number;
  brokenHandAbilities: AbilitySlot[];
  brokenSkull: boolean;
  skyDiveStartY: number;
  daggerBleedRemaining: number;
  daggerBleedTimer: number;
  daggerAttackerSlot: 'p1' | 'p2' | 'p3' | 'p4' | null;
  invulnTimer: number;
  counterTimingWindow: number;
  hitFlashTimer: number;
  pendingCounterTargetX: number | null;
  knockoutCinematic: KnockoutCinematic;
  grappleCinematic: GrappleCinematic;
  afterimages: AfterimageGhost[];
  limbTrail: TrailPoint[];
  stats: {
    damageDealt: number;
    abilitiesLanded: number;
    countersSucceeded: number;
    attacksBlocked: number;
  };
}

export interface VfxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  kind: 'spark' | 'dust' | 'ember' | 'smoke' | 'slice';
}

export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  orientation: 'ground' | 'vertical' | 'radial';
  lineWidth: number;
}

export interface SlashEffect {
  x: number;
  y: number;
  facing: 1 | -1;
  radius: number;
  startAngle: number;
  endAngle: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

export interface ImpactFlash {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
  spikes: number;
  rotation: number;
}

export interface CombatCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface Camera2D {
  x: number;
  y: number;
  zoom: number;
  shakeIntensity: number;
  shakeX: number;
  shakeY: number;
  cinematicDim: number;
}

export interface FighterInput {
  left: boolean;
  right: boolean;
  jump: boolean;
  crouch: boolean;
  block: boolean;
  normalAttack: boolean;
  ability1: boolean;
  ability2: boolean;
  ability3: boolean;
  special: boolean;
  dodge: boolean;
}

export interface ReplayFighterFrame {
  slot: 'p1' | 'p2' | 'p3' | 'p4';
  fighterClass: FighterClass;
  isAltPalette: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  trailHp: number;
  maxHp: number;
  shieldHp: number;
  maxShield: number;
  shieldBroken: boolean;
  shieldPermanentlyBroken: boolean;
  animState: AnimState;
  stateTime: number;
  stateDuration: number;
  subStep: number;
  flooredTimer: number;
  enragedTimer: number;
  chargeTimer: number;
  treadmillSpeedTimer: number;
  flow: number;
  blackAuraTimer: number;
  brokenHandAbilities: AbilitySlot[];
  brokenSkull: boolean;
  daggerBleedRemaining: number;
  hitFlashTimer: number;
  knockoutCinematic: KnockoutCinematic;
  grappleCinematic: GrappleCinematic;
  afterimages: AfterimageGhost[];
  limbTrail: TrailPoint[];
}

export interface ReplayFrame {
  globalTime: number;
  p1: ReplayFighterFrame;
  p2: ReplayFighterFrame;
  particles: VfxParticle[];
  shockwaves: ShockwaveRing[];
  slashes: SlashEffect[];
  flashes: ImpactFlash[];
  callouts: CombatCallout[];
}

export interface PracticeHudState {
  enabled: boolean;
  dummyBehavior: DummyBehavior;
  instantCooldowns: boolean;
  comboHits: number;
  comboDamage: number;
  lastHitDamage: number;
  bestComboHits: number;
  bestComboDamage: number;
  totalDamage: number;
}

export interface HudSnapshot {
  phase: MatchPhase;
  mode: GameMode;
  timerSeconds: number;
  replayProgress: number;
  bannerText: string | null;
  bannerSubtext: string | null;
  eventToast: { text: string; color: string; id: number } | null;
  winner: 'p1' | 'p2' | 'draw' | null;
  p1: FighterHudData;
  p2: FighterHudData;
  ffaOpponents?: FighterHudData[];
  practice: PracticeHudState;
}

export interface FighterHudData {
  fighterClass: FighterClass;
  name: string;
  title: string;
  hp: number;
  trailHp: number;
  maxHp: number;
  shieldHp: number;
  maxShield: number;
  shieldBroken: boolean;
  shieldPermanentlyBroken: boolean;
  animState: AnimState;
  stunRemaining: number;
  flooredRemaining: number;
  enragedRemaining: number;
  chargeRemaining: number;
  treadmillSpeedRemaining: number;
  flow: number;
  blackAuraRemaining: number;
  brokenHandAbilities: AbilitySlot[];
  brokenSkull: boolean;
  daggerBleedRemaining: number;
  specialReady: boolean;
  cooldowns: FighterState['cooldowns'];
  maxCooldowns: FighterState['maxCooldowns'];
  stats: FighterState['stats'];
}

export type SfxEventName =
  | 'ringBell'
  | 'whoosh'
  | 'normalPunch'
  | 'heavyPunch'
  | 'barrageHit'
  | 'kick'
  | 'knifeSlice'
  | 'block'
  | 'dodge'
  | 'counterSuccess'
  | 'enragement'
  | 'stun'
  | 'knockoutShockwave'
  | 'knockoutCrash'
  | 'victory';

export interface SfxEventItem {
  name: SfxEventName;
  arg?: number;
  argBool?: boolean;
}

export interface MultiplayerStateFrame {
  phase: MatchPhase;
  timerSeconds: number;
  globalTime: number;
  replayProgress: number;
  bannerText: string | null;
  bannerSubtext: string | null;
  eventToast: { text: string; color: string; id: number } | null;
  winner: 'p1' | 'p2' | 'draw' | null;
  p1: FighterState;
  p2: FighterState;
  camera: Camera2D;
  particles: VfxParticle[];
  shockwaves: ShockwaveRing[];
  slashes: SlashEffect[];
  flashes: ImpactFlash[];
  callouts: CombatCallout[];
  sfxEvents: SfxEventItem[];
}

