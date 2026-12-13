export type FighterClass = 'boxer' | 'karate';

export type Difficulty = 'easy' | 'normal' | 'hard';

export type ScreenView = 'MAIN_MENU' | 'HOW_TO_PLAY' | 'SETTINGS' | 'SETUP' | 'COMBAT';

export type MatchPhase = 'INTRO' | 'FIGHTING' | 'PAUSED' | 'FINISHED';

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
export const STAGE_WIDTH = 1440;
export const ARENA_LEFT_BOUND = 230;
export const ARENA_RIGHT_BOUND = 1210;
export const GRAVITY = 2150;
export const MATCH_DURATION_SECONDS = 180;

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
        description: 'Fast boxing jab/cross strike with brief recovery.',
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
        cooldown: 120,
        damageText: '50 HP',
        effectBadge: 'Cinematic',
        description: 'Shockwave left hook launches opponent out of the ring into a brutal uppercut return.',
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
        description: 'Crisp martial arts palm punch or snap kick.',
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

export interface FighterState {
  slot: 'p1' | 'p2';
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
  enragedTimer: number;
  invulnTimer: number;
  counterTimingWindow: number;
  hitFlashTimer: number;
  pendingCounterTargetX: number | null;
  knockoutCinematic: KnockoutCinematic;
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

export interface HudSnapshot {
  phase: MatchPhase;
  timerSeconds: number;
  bannerText: string | null;
  bannerSubtext: string | null;
  eventToast: { text: string; color: string; id: number } | null;
  winner: 'p1' | 'p2' | 'draw' | null;
  p1: FighterHudData;
  p2: FighterHudData;
}

export interface FighterHudData {
  fighterClass: FighterClass;
  name: string;
  title: string;
  hp: number;
  trailHp: number;
  maxHp: number;
  animState: AnimState;
  stunRemaining: number;
  enragedRemaining: number;
  specialReady: boolean;
  cooldowns: FighterState['cooldowns'];
  maxCooldowns: FighterState['maxCooldowns'];
  stats: FighterState['stats'];
}
