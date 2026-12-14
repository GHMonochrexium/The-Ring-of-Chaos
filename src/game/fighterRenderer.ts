import type {
  AfterimageGhost,
  AnimState,
  FighterClass,
  FighterState,
  GrappleCinematic,
  ReplayFighterFrame,
} from './types.ts';

interface Vec2 {
  x: number;
  y: number;
}

interface PoseAngles {
  hipY: number;
  hipX: number;
  torsoTilt: number;
  headTilt: number;
  leadShoulder: number;
  leadElbow: number;
  rearShoulder: number;
  rearElbow: number;
  leadHip: number;
  leadKnee: number;
  rearHip: number;
  rearKnee: number;
  squashX: number;
  squashY: number;
  bodyRotate: number;
  knifeHandOpen: boolean;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutQuad(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function basePose(fighterClass: FighterClass): PoseAngles {
  if (fighterClass === 'boxer') {
    return {
      hipY: -65,
      hipX: 0,
      torsoTilt: 0.14,
      headTilt: -0.05,
      leadShoulder: 0.98,
      leadElbow: 1.65,
      rearShoulder: 0.62,
      rearElbow: 1.95,
      leadHip: 0.36,
      leadKnee: -0.34,
      rearHip: -0.34,
      rearKnee: -0.26,
      squashX: 1,
      squashY: 1,
      bodyRotate: 0,
      knifeHandOpen: false,
    };
  }
  if (fighterClass === 'wrestler') {
    return {
      hipY: -61,
      hipX: 0,
      torsoTilt: 0.2,
      headTilt: -0.08,
      leadShoulder: 1.15,
      leadElbow: 1.05,
      rearShoulder: 0.42,
      rearElbow: 1.48,
      leadHip: 0.48,
      leadKnee: -0.52,
      rearHip: -0.46,
      rearKnee: -0.44,
      squashX: 1.04,
      squashY: 0.98,
      bodyRotate: 0,
      knifeHandOpen: true,
    };
  }
  if (fighterClass === 'bone_breaker') {
    return {
      hipY: -64,
      hipX: 0,
      torsoTilt: 0.16,
      headTilt: -0.06,
      leadShoulder: 1.08,
      leadElbow: 1.38,
      rearShoulder: 0.36,
      rearElbow: 1.62,
      leadHip: 0.42,
      leadKnee: -0.42,
      rearHip: -0.38,
      rearKnee: -0.34,
      squashX: 1,
      squashY: 1,
      bodyRotate: 0,
      knifeHandOpen: false,
    };
  }
  if (fighterClass === 'sky_assassin') {
    return {
      hipY: -61,
      hipX: 0,
      torsoTilt: 0.24,
      headTilt: -0.1,
      leadShoulder: 0.92,
      leadElbow: 1.48,
      rearShoulder: -0.35,
      rearElbow: 1.42,
      leadHip: 0.48,
      leadKnee: -0.56,
      rearHip: -0.46,
      rearKnee: -0.42,
      squashX: 0.98,
      squashY: 1.02,
      bodyRotate: 0,
      knifeHandOpen: false,
    };
  }
  if (fighterClass === 'momentumist') {
    return {
      hipY: -62,
      hipX: 0,
      torsoTilt: 0.26,
      headTilt: -0.08,
      leadShoulder: 1.02,
      leadElbow: 1.42,
      rearShoulder: -0.28,
      rearElbow: 1.56,
      leadHip: 0.52,
      leadKnee: -0.58,
      rearHip: -0.52,
      rearKnee: -0.38,
      squashX: 1,
      squashY: 1,
      bodyRotate: 0,
      knifeHandOpen: false,
    };
  }
  return {
    hipY: -64,
    hipX: 0,
    torsoTilt: 0.08,
    headTilt: -0.02,
    leadShoulder: 1.05,
    leadElbow: 1.08,
    rearShoulder: -0.22,
    rearElbow: 1.75,
    leadHip: 0.44,
    leadKnee: -0.4,
    rearHip: -0.44,
    rearKnee: -0.32,
    squashX: 1,
    squashY: 1,
    bodyRotate: 0,
    knifeHandOpen: false,
  };
}

function strikeCurve(progress: number): number {
  if (progress < 0.24) {
    return -easeInOutQuad(progress / 0.24) * 0.45;
  }
  if (progress < 0.54) {
    return lerp(-0.45, 1.0, easeOutCubic((progress - 0.24) / 0.3));
  }
  return lerp(1.0, 0, easeInOutQuad((progress - 0.54) / 0.46));
}

function computePose(
  animState: AnimState,
  fighterClass: FighterClass,
  stateTime: number,
  stateDuration: number,
  subStep: number,
  globalTime: number,
  vy: number,
  knockoutPhase?: FighterState['knockoutCinematic']['phase'],
  grapple?: GrappleCinematic,
  isFloored = false
): PoseAngles {
  const isBoxer = fighterClass === 'boxer';
  const isWrestler = fighterClass === 'wrestler';
  const isBoneBreaker = fighterClass === 'bone_breaker';
  const isSkyAssassin = fighterClass === 'sky_assassin';
  const isMomentumist = fighterClass === 'momentumist';
  const base = basePose(fighterClass);
  const p = { ...base };
  const progress = stateDuration > 0 ? clamp(stateTime / stateDuration, 0, 1) : 0;

  switch (animState) {
    case 'IDLE': {
      const freq = isBoxer ? 5.6 : 3.9;
      const w = Math.sin(globalTime * freq);
      const w2 = Math.cos(globalTime * freq * 0.5);
      p.hipY += w * (isBoxer ? 3.2 : 2.0);
      p.torsoTilt += w2 * (isBoxer ? 0.055 : 0.025);
      p.leadShoulder += w * 0.08;
      p.rearShoulder -= w * 0.06;
      break;
    }
    case 'WALK_FORWARD': {
      const c = globalTime * 9.8;
      const s = Math.sin(c);
      const cos = Math.cos(c);
      p.hipY += Math.abs(cos) * -3.5;
      p.torsoTilt += 0.14;
      p.leadHip = 0.1 + s * 0.48;
      p.leadKnee = -0.25 - Math.max(0, -cos) * 0.55;
      p.rearHip = -0.1 - s * 0.48;
      p.rearKnee = -0.25 - Math.max(0, cos) * 0.55;
      p.leadShoulder -= s * 0.16;
      p.rearShoulder += s * 0.16;
      break;
    }
    case 'WALK_BACKWARD': {
      const c = -globalTime * 8.4;
      const s = Math.sin(c);
      const cos = Math.cos(c);
      p.hipY += Math.abs(cos) * -2.8;
      p.torsoTilt -= 0.08;
      p.leadHip = 0.15 + s * 0.42;
      p.leadKnee = -0.3 - Math.max(0, -cos) * 0.45;
      p.rearHip = -0.15 - s * 0.42;
      p.rearKnee = -0.3 - Math.max(0, cos) * 0.45;
      p.leadShoulder += 0.14;
      p.rearShoulder += 0.14;
      break;
    }
    case 'JUMP': {
      const asc = vy >= 0;
      p.hipY = -62;
      p.torsoTilt = asc ? 0.18 : -0.06;
      p.leadHip = asc ? 0.85 : 0.42;
      p.leadKnee = asc ? -1.35 : -0.6;
      p.rearHip = asc ? 0.3 : -0.25;
      p.rearKnee = asc ? -1.1 : -0.45;
      p.leadShoulder = asc ? 1.55 : 0.95;
      p.leadElbow = 1.25;
      p.rearShoulder = asc ? 1.15 : 0.7;
      p.squashX = asc ? 0.94 : 1.03;
      p.squashY = asc ? 1.07 : 0.97;
      break;
    }
    case 'CROUCH': {
      p.hipY = -42;
      p.torsoTilt = 0.25;
      p.leadHip = 0.92;
      p.leadKnee = -1.45;
      p.rearHip = -0.25;
      p.rearKnee = -1.25;
      p.leadShoulder = 1.15;
      p.leadElbow = 1.85;
      p.rearShoulder = 0.95;
      p.rearElbow = 2.05;
      p.squashX = 1.06;
      p.squashY = 0.92;
      break;
    }
    case 'BLOCK': {
      const brace = Math.sin(stateTime * 18) * 0.025;
      p.hipY = -58;
      p.torsoTilt = -0.06 + brace;
      p.headTilt = 0.15;
      p.leadShoulder = 1.42;
      p.leadElbow = 2.18;
      p.rearShoulder = 1.32;
      p.rearElbow = 2.26;
      p.leadHip = 0.48;
      p.leadKnee = -0.58;
      p.rearHip = -0.48;
      p.rearKnee = -0.48;
      break;
    }
    case 'NORMAL_ATTACK': {
      const ext = strikeCurve(progress);
      if (isBoxer) {
        if (subStep % 2 === 0) {
          // Crisp Lead Jab
          p.torsoTilt += ext * 0.18;
          p.hipX += ext * 10;
          p.leadShoulder = lerp(base.leadShoulder, 1.6, Math.max(0, ext));
          p.leadElbow = lerp(base.leadElbow, 0.08, Math.max(0, ext));
        } else {
          // Crisp Rear Cross
          p.torsoTilt += ext * 0.28;
          p.hipX += ext * 14;
          p.rearShoulder = lerp(base.rearShoulder, 1.62, Math.max(0, ext));
          p.rearElbow = lerp(base.rearElbow, 0.06, Math.max(0, ext));
        }
      } else if (isWrestler || isBoneBreaker || isSkyAssassin || isMomentumist) {
        // Wrestler Quick Punch (2 HP) / Bone Breaker (4 HP) / Sky Assassin (10-100 HP) / Momentumist (4-8 HP speed-scaled)
        p.knifeHandOpen = false;
        p.torsoTilt += ext * (isSkyAssassin || isMomentumist ? 0.28 : 0.2);
        p.hipX += ext * 10;
        if (subStep % 2 === 0) {
          p.leadShoulder = lerp(base.leadShoulder, isSkyAssassin && vy < -400 ? 0.65 : 1.56, Math.max(0, ext));
          p.leadElbow = lerp(base.leadElbow, 0.12, Math.max(0, ext));
        } else {
          p.rearShoulder = lerp(base.rearShoulder, isSkyAssassin && vy < -400 ? 0.62 : 1.58, Math.max(0, ext));
          p.rearElbow = lerp(base.rearElbow, 0.1, Math.max(0, ext));
        }
      } else {
        if (subStep % 2 === 0) {
          // Karate Palm / Reverse Punch
          p.torsoTilt += ext * 0.22;
          p.hipX += ext * 12;
          p.leadShoulder = lerp(base.leadShoulder, 1.62, Math.max(0, ext));
          p.leadElbow = lerp(base.leadElbow, 0.08, Math.max(0, ext));
        } else {
          // Karate Snap Kick
          const k = Math.max(0, ext);
          p.torsoTilt = lerp(base.torsoTilt, -0.35, k);
          p.leadHip = lerp(base.leadHip, 1.72, k);
          p.leadKnee = lerp(base.leadKnee, -0.06, k);
        }
      }
      break;
    }
    case 'ABILITY_1': {
      const ext = strikeCurve(progress);
      if (isBoxer) {
        // LEFT HOOK: rapid rotating hook with torso torque
        p.hipX += ext * 16;
        p.torsoTilt = lerp(-0.12, 0.38, Math.max(0, ext));
        p.leadShoulder = lerp(0.3, 1.68, Math.max(0, ext));
        p.leadElbow = lerp(1.9, 0.95, Math.max(0, ext)); // hooked elbow arc!
        p.rearShoulder = 0.65;
        p.rearElbow = 2.05;
        p.squashX = 1 + Math.max(0, ext) * 0.08;
      } else if (isWrestler) {
        // FLOORING SKYDIVE grab reach / slam
        if (grapple?.active && grapple.kind === 'SKYDIVE') {
          const gt = grapple.phaseDuration > 0 ? clamp(grapple.timer / grapple.phaseDuration, 0, 1) : 0;
          if (grapple.phase === 'GRAB') {
            p.hipY = -58;
            p.torsoTilt = 0.38;
            p.leadShoulder = 1.62;
            p.leadElbow = 0.22;
            p.rearShoulder = 1.48;
            p.rearElbow = 0.34;
          } else {
            p.hipY = lerp(-76, -42, gt);
            p.torsoTilt = lerp(-0.1, 0.72, gt);
            p.leadShoulder = lerp(2.2, 0.95, gt);
            p.leadElbow = 0.3;
            p.rearShoulder = lerp(2.1, 0.88, gt);
            p.rearElbow = 0.35;
          }
        } else {
          const g = Math.max(0, ext);
          p.torsoTilt = lerp(0.15, 0.46, g);
          p.hipX += g * 18;
          p.leadShoulder = lerp(1.0, 1.62, g);
          p.leadElbow = lerp(1.0, 0.14, g);
          p.rearShoulder = lerp(0.5, 1.38, g);
          p.rearElbow = lerp(1.3, 0.28, g);
        }
      } else if (isBoneBreaker) {
        // NECK HOLD: reach out and slam opponent head into the ground
        if (grapple?.active && grapple.kind === 'NECK_HOLD') {
          const gt = grapple.phaseDuration > 0 ? clamp(grapple.timer / grapple.phaseDuration, 0, 1) : 0;
          if (grapple.phase === 'NECK_GRAB') {
            p.hipY = -60;
            p.torsoTilt = 0.28;
            p.leadShoulder = 1.65;
            p.leadElbow = 0.22;
            p.rearShoulder = 0.72;
            p.rearElbow = 1.45;
          } else {
            p.hipY = lerp(-66, -46, gt);
            p.torsoTilt = lerp(-0.08, 0.68, gt);
            p.leadShoulder = lerp(2.25, 0.75, gt);
            p.leadElbow = 0.25;
            p.rearShoulder = 0.9;
            p.rearElbow = 1.2;
          }
        } else {
          const g = Math.max(0, ext);
          p.torsoTilt = lerp(0.16, 0.44, g);
          p.hipX += g * 18;
          p.leadShoulder = lerp(1.08, 1.64, g);
          p.leadElbow = lerp(1.2, 0.14, g);
        }
      } else if (isSkyAssassin) {
        // AERIAL: burst skyward pushing enemies away
        const leap = easeOutCubic(clamp(progress * 1.4, 0, 1));
        p.hipY = -58;
        p.torsoTilt = lerp(0.32, -0.18, leap);
        p.leadShoulder = lerp(1.5, 2.35, leap);
        p.leadElbow = 0.22;
        p.rearShoulder = lerp(-0.5, -1.35, leap);
        p.rearElbow = 0.25;
        p.leadHip = 0.92;
        p.leadKnee = -1.35;
        p.rearHip = 0.25;
        p.rearKnee = -1.05;
        p.squashX = 0.92;
        p.squashY = 1.09;
      } else if (isMomentumist) {
        // CHARGE: kinetic speed burst coil with dark bluish-blackish aura
        const flare = Math.sin(progress * Math.PI);
        p.hipY = lerp(-62, -52, flare);
        p.torsoTilt = lerp(0.26, -0.14, flare);
        p.leadShoulder = lerp(1.0, -0.42, flare);
        p.leadElbow = 1.65;
        p.rearShoulder = lerp(-0.28, -0.58, flare);
        p.rearElbow = 1.72;
        p.leadHip = 0.62;
        p.leadKnee = -0.78;
        p.rearHip = -0.58;
        p.rearKnee = -0.62;
      } else {
        // KARATE KICK: strong forward thrust kick
        const k = Math.max(0, ext);
        p.torsoTilt = lerp(0.1, -0.46, k);
        p.hipX += k * 18;
        p.leadHip = lerp(0.4, 1.88, k);
        p.leadKnee = lerp(-0.85, -0.04, k);
        p.rearHip = lerp(-0.4, -0.18, k);
        p.leadShoulder = 0.45;
        p.leadElbow = 1.65;
      }
      break;
    }
    case 'ABILITY_2': {
      if (isBoxer) {
        // BOXER BARRAGE: 3 rapid alternating punches
        const punchCycle = (progress * 3) % 1;
        const punchIndex = Math.floor(progress * 3);
        const thrust = Math.sin(punchCycle * Math.PI);
        p.hipX += 14;
        p.torsoTilt = 0.28 + thrust * 0.14;
        if (punchIndex % 2 === 0) {
          p.leadShoulder = lerp(0.85, 1.65, thrust);
          p.leadElbow = lerp(1.7, 0.08, thrust);
          p.rearShoulder = 0.72;
          p.rearElbow = 2.05;
        } else {
          p.rearShoulder = lerp(0.75, 1.68, thrust);
          p.rearElbow = lerp(1.85, 0.06, thrust);
          p.leadShoulder = 0.7;
          p.leadElbow = 1.95;
        }
      } else if (isWrestler) {
        // HYPNOTISING HEADLOCK
        if (grapple?.active && grapple.kind === 'HEADLOCK') {
          const gt = grapple.phaseDuration > 0 ? clamp(grapple.timer / grapple.phaseDuration, 0, 1) : 0;
          if (grapple.phase === 'HEADLOCK_HOLD') {
            const squeeze = Math.sin(globalTime * 10) * 0.06;
            p.hipY = -56;
            p.torsoTilt = 0.34 + squeeze;
            p.leadShoulder = 1.48;
            p.leadElbow = 1.45;
            p.rearShoulder = 1.12;
            p.rearElbow = 1.72;
          } else {
            // ARENA_THROW heave!
            p.hipY = -62;
            p.torsoTilt = lerp(0.42, -0.34, easeOutCubic(gt));
            p.leadShoulder = lerp(1.5, 2.35, gt);
            p.leadElbow = 0.3;
            p.rearShoulder = lerp(1.2, 2.15, gt);
            p.rearElbow = 0.35;
          }
        } else {
          const g = Math.max(0, strikeCurve(progress));
          p.torsoTilt = lerp(0.15, 0.42, g);
          p.hipX += g * 16;
          p.leadShoulder = lerp(1.0, 1.56, g);
          p.leadElbow = lerp(1.1, 0.25, g);
          p.rearShoulder = lerp(0.5, 1.42, g);
          p.rearElbow = lerp(1.4, 0.45, g);
        }
      } else if (isBoneBreaker) {
        // HAND BREAK: grab both hands -> twist -> push away
        if (grapple?.active && grapple.kind === 'HAND_BREAK') {
          const gt = grapple.phaseDuration > 0 ? clamp(grapple.timer / grapple.phaseDuration, 0, 1) : 0;
          if (grapple.phase === 'HAND_GRAB') {
            p.torsoTilt = 0.3;
            p.leadShoulder = 1.55;
            p.leadElbow = 0.35;
            p.rearShoulder = 1.45;
            p.rearElbow = 0.45;
          } else if (grapple.phase === 'HAND_TWIST') {
            const wrench = Math.sin(gt * Math.PI * 3) * 0.22;
            p.hipY = -58;
            p.torsoTilt = 0.26 + wrench * 0.3;
            p.leadShoulder = 1.5 + wrench;
            p.leadElbow = 0.55;
            p.rearShoulder = 1.42 - wrench;
            p.rearElbow = 0.55;
          } else {
            // HAND_PUSH
            p.torsoTilt = lerp(0.1, 0.48, easeOutCubic(gt));
            p.hipX += gt * 16;
            p.leadShoulder = lerp(1.1, 1.72, gt);
            p.leadElbow = 0.1;
            p.rearShoulder = lerp(1.0, 1.65, gt);
            p.rearElbow = 0.12;
          }
        } else {
          const g = Math.max(0, strikeCurve(progress));
          p.torsoTilt = lerp(0.16, 0.44, g);
          p.hipX += g * 16;
          p.leadShoulder = lerp(1.0, 1.58, g);
          p.leadElbow = lerp(1.2, 0.18, g);
          p.rearShoulder = lerp(0.4, 1.48, g);
          p.rearElbow = lerp(1.4, 0.28, g);
        }
      } else if (isSkyAssassin || isMomentumist) {
        // EXTREMIAL DASH / MOMENTUMAL DASH: sleek ultra-fast horizontal dash
        const dash = Math.sin(progress * Math.PI);
        p.hipY = -54;
        p.torsoTilt = lerp(0.26, 0.78, dash);
        p.headTilt = -0.35;
        p.leadShoulder = isMomentumist ? 1.45 : -0.78;
        p.leadElbow = isMomentumist ? 0.18 : 0.25;
        p.rearShoulder = -0.95;
        p.rearElbow = 0.3;
        p.leadHip = 0.65;
        p.leadKnee = -0.95;
        p.rearHip = -0.82;
        p.rearKnee = -0.35;
        p.squashX = 1.14;
        p.squashY = 0.89;
      } else {
        // KNIFE STRIKE: rapid slicing shuto hand chop!
        p.knifeHandOpen = true;
        if (progress < 0.28) {
          const w = easeInOutQuad(progress / 0.28);
          p.torsoTilt = lerp(0.08, -0.18, w);
          p.leadShoulder = lerp(1.0, 2.35, w);
          p.leadElbow = lerp(1.1, 0.65, w);
        } else if (progress < 0.62) {
          const s = easeOutCubic((progress - 0.28) / 0.34);
          p.hipX += s * 22;
          p.torsoTilt = lerp(-0.18, 0.34, s);
          p.leadShoulder = lerp(2.35, 0.92, s);
          p.leadElbow = lerp(0.65, 0.08, s);
        } else {
          const r = easeInOutQuad((progress - 0.62) / 0.38);
          p.torsoTilt = lerp(0.34, base.torsoTilt, r);
          p.leadShoulder = lerp(0.92, base.leadShoulder, r);
          p.leadElbow = lerp(0.08, base.leadElbow, r);
        }
      }
      break;
    }
    case 'ABILITY_3_STANCE': {
      const pulse = Math.sin(stateTime * 22) * 0.04;
      p.hipY = -56;
      p.torsoTilt = -0.12 + pulse;
      p.leadShoulder = 1.48;
      p.leadElbow = 1.55;
      p.rearShoulder = 0.45;
      p.rearElbow = 2.0;
      p.leadHip = 0.56;
      p.leadKnee = -0.7;
      break;
    }
    case 'ABILITY_3_EXECUTE': {
      if (isBoxer) {
        // PUNCHING COUNTER: Left Hook (0..0.33) -> Right Hook (0.33..0.66) -> Uppercut (0.66..1.0)
        if (progress < 0.33) {
          const t = Math.sin((progress / 0.33) * Math.PI);
          p.hipX += 14;
          p.torsoTilt = 0.25 * t;
          p.leadShoulder = lerp(0.5, 1.65, t);
          p.leadElbow = lerp(1.7, 0.85, t);
        } else if (progress < 0.66) {
          const t = Math.sin(((progress - 0.33) / 0.33) * Math.PI);
          p.hipX += 18;
          p.torsoTilt = 0.34 * t;
          p.rearShoulder = lerp(0.4, 1.68, t);
          p.rearElbow = lerp(1.8, 0.8, t);
        } else {
          const t = (progress - 0.66) / 0.34;
          const up = Math.sin(clamp(t * 1.15, 0, 1) * Math.PI);
          p.hipY = -65 - up * 18;
          p.hipX += 20;
          p.torsoTilt = lerp(0.35, -0.24, up);
          p.rearShoulder = lerp(0.3, 2.75, up);
          p.rearElbow = lerp(1.5, 0.32, up);
        }
      } else if (isWrestler) {
        // HOLD OFF: head grab -> tornado spin -> launch out -> air groundslam
        if (grapple?.active && grapple.kind === 'HOLD_OFF') {
          const gt = grapple.phaseDuration > 0 ? clamp(grapple.timer / grapple.phaseDuration, 0, 1) : 0;
          if (grapple.phase === 'HEAD_HOLD') {
            p.hipY = -60;
            p.torsoTilt = 0.28;
            p.leadShoulder = 1.62;
            p.leadElbow = 0.45;
            p.rearShoulder = 1.54;
            p.rearElbow = 0.55;
          } else if (grapple.phase === 'TORNADO_SPIN') {
            const spinWobble = Math.sin(globalTime * 28);
            p.hipY = -63;
            p.torsoTilt = spinWobble * 0.16;
            p.leadShoulder = 1.55;
            p.leadElbow = 0.1;
            p.rearShoulder = -1.55;
            p.rearElbow = -0.1;
            p.squashX = 0.85 + Math.abs(spinWobble) * 0.25;
          } else if (grapple.phase === 'RING_OUT_LAUNCH') {
            p.torsoTilt = lerp(0.25, -0.35, gt);
            p.leadShoulder = lerp(1.5, 2.55, gt);
            p.leadElbow = 0.15;
            p.rearShoulder = lerp(1.3, 2.45, gt);
            p.rearElbow = 0.2;
          } else {
            // AIR_GROUNDSLAM
            p.hipY = -56;
            p.torsoTilt = lerp(-0.15, 0.65, gt);
            p.leadShoulder = lerp(2.5, 0.85, gt);
            p.leadElbow = 0.25;
            p.rearShoulder = lerp(2.4, 0.8, gt);
            p.rearElbow = 0.3;
          }
        } else {
          const g = Math.max(0, strikeCurve(progress));
          p.torsoTilt = lerp(0.15, 0.42, g);
          p.hipX += g * 18;
          p.leadShoulder = lerp(1.0, 1.66, g);
          p.leadElbow = lerp(1.0, 0.18, g);
          p.rearShoulder = lerp(0.5, 1.52, g);
          p.rearElbow = lerp(1.3, 0.22, g);
        }
      } else if (isBoneBreaker) {
        // FLOW: shadow speed surge with i-frames
        const pulse = Math.sin(progress * Math.PI);
        p.hipY = lerp(-64, -52, pulse);
        p.torsoTilt = lerp(0.16, -0.18, pulse);
        p.leadShoulder = lerp(1.08, -0.35, pulse);
        p.leadElbow = 1.25;
        p.rearShoulder = lerp(0.36, -0.45, pulse);
        p.rearElbow = 1.35;
        p.squashX = 1 - pulse * 0.08;
        p.squashY = 1 + pulse * 0.06;
      } else if (isSkyAssassin) {
        // SKY TELEPORT: coiled airborne assassin arrival pose
        const pop = Math.sin(progress * Math.PI);
        p.hipY = -58;
        p.torsoTilt = 0.28;
        p.leadShoulder = 1.15;
        p.leadElbow = 1.45;
        p.rearShoulder = -0.45;
        p.rearElbow = 1.5;
        p.leadHip = 0.98;
        p.leadKnee = -1.48;
        p.rearHip = 0.45;
        p.rearKnee = -1.25;
        p.squashX = 1 - pop * 0.1;
        p.squashY = 1 + pop * 0.1;
      } else if (isMomentumist) {
        // HUMAN TREADMILL: 2 punches -> uppercut -> axe kick -> 3s treadmill sprint -> throw
        const gt =
          grapple && grapple.phaseDuration > 0
            ? clamp(grapple.timer / grapple.phaseDuration, 0, 1)
            : progress;
        const phase = grapple?.phase ?? 'TM_ENGAGE';
        if (phase === 'TM_PUNCHES') {
          const cyc = (gt * 2) % 1;
          const idx = Math.floor(gt * 2);
          const thrust = Math.sin(cyc * Math.PI);
          p.torsoTilt = 0.28 + thrust * 0.14;
          if (idx % 2 === 0) {
            p.leadShoulder = lerp(0.85, 1.65, thrust);
            p.leadElbow = lerp(1.6, 0.08, thrust);
          } else {
            p.rearShoulder = lerp(0.8, 1.68, thrust);
            p.rearElbow = lerp(1.6, 0.08, thrust);
          }
        } else if (phase === 'TM_UPPERCUT') {
          const up = Math.sin(clamp(gt * 1.15, 0, 1) * Math.PI);
          p.hipY = -64 - up * 16;
          p.torsoTilt = lerp(0.32, -0.24, up);
          p.rearShoulder = lerp(0.35, 2.75, up);
          p.rearElbow = lerp(1.45, 0.26, up);
        } else if (phase === 'TM_AXE_KICK') {
          if (gt < 0.42) {
            const lift = easeOutCubic(gt / 0.42);
            p.torsoTilt = lerp(0.1, -0.3, lift);
            p.leadHip = lerp(0.4, 2.65, lift);
            p.leadKnee = -0.15;
          } else {
            const chop = easeOutCubic((gt - 0.42) / 0.58);
            p.torsoTilt = lerp(-0.3, 0.48, chop);
            p.leadHip = lerp(2.65, 0.65, chop);
            p.leadKnee = -0.08;
          }
        } else if (phase === 'TM_TREADMILL_RUN') {
          const c = globalTime * 32;
          const s = Math.sin(c);
          const cos = Math.cos(c);
          p.hipY = -60 + Math.abs(cos) * -4;
          p.torsoTilt = 0.44;
          p.leadHip = 0.22 + s * 0.85;
          p.leadKnee = -0.45 - Math.max(0, -cos) * 0.85;
          p.rearHip = 0.05 - s * 0.85;
          p.rearKnee = -0.45 - Math.max(0, cos) * 0.85;
          p.leadShoulder = -0.2 + s * 0.95;
          p.leadElbow = 1.45;
          p.rearShoulder = -0.2 - s * 0.95;
          p.rearElbow = 1.45;
        } else if (phase === 'TM_THROW_BOOST') {
          p.torsoTilt = lerp(0.42, -0.32, easeOutCubic(gt));
          p.leadShoulder = lerp(1.4, 2.45, gt);
          p.leadElbow = 0.25;
          p.rearShoulder = lerp(1.2, 2.3, gt);
          p.rearElbow = 0.3;
        } else {
          const g = Math.max(0, strikeCurve(progress));
          p.torsoTilt = lerp(0.24, 0.5, g);
          p.hipX += g * 18;
          p.leadShoulder = lerp(1.0, 1.66, g);
          p.leadElbow = lerp(1.2, 0.14, g);
        }
      } else {
        // COUNTER KICK: explosive high counter kick
        const ext = strikeCurve(progress);
        const k = Math.max(0, ext);
        p.hipX += k * 20;
        p.torsoTilt = lerp(0.1, -0.48, k);
        p.leadHip = lerp(0.4, 1.94, k);
        p.leadKnee = lerp(-0.7, -0.04, k);
      }
      break;
    }
    case 'SPECIAL': {
      if (isBoxer) {
        if (knockoutPhase === 'UPPERCUT_INTERCEPT') {
          const s = easeOutCubic(clamp(progress * 1.4, 0, 1));
          p.hipY = lerp(-56, -88, s);
          p.hipX += s * 22;
          p.torsoTilt = lerp(0.4, -0.26, s);
          p.rearShoulder = lerp(-0.3, 2.82, s);
          p.rearElbow = lerp(1.5, 0.26, s);
          p.squashX = 0.93;
          p.squashY = 1.09;
        } else {
          // Colossal Knockout Left Hook
          const ext = strikeCurve(progress);
          p.hipX += ext * 24;
          p.torsoTilt = lerp(-0.2, 0.45, Math.max(0, ext));
          p.leadShoulder = lerp(0.15, 1.72, Math.max(0, ext));
          p.leadElbow = lerp(1.9, 0.72, Math.max(0, ext));
          p.squashX = 1 + Math.max(0, ext) * 0.1;
        }
      } else if (isWrestler) {
        // FINAL EXECUTION: 5 ground punches -> throw -> midair barrage -> slam -> axe kick
        p.knifeHandOpen = false;
        const gt =
          grapple && grapple.phaseDuration > 0
            ? clamp(grapple.timer / grapple.phaseDuration, 0, 1)
            : progress;
        const phase = grapple?.phase ?? 'AXE_KICK';

        if (phase === 'GROUND_PUNCHES') {
          const cyc = (gt * 5) % 1;
          const idx = Math.floor(gt * 5);
          const slam = Math.sin(cyc * Math.PI);
          p.hipY = -44;
          p.torsoTilt = 0.72 + slam * 0.18;
          p.leadHip = 0.95;
          p.leadKnee = -1.45;
          p.rearHip = -0.35;
          p.rearKnee = -1.2;
          if (idx % 2 === 0) {
            p.leadShoulder = lerp(1.6, 0.55, slam);
            p.leadElbow = 0.22;
            p.rearShoulder = 1.5;
            p.rearElbow = 1.4;
          } else {
            p.rearShoulder = lerp(1.6, 0.52, slam);
            p.rearElbow = 0.22;
            p.leadShoulder = 1.5;
            p.leadElbow = 1.4;
          }
        } else if (phase === 'ARENA_THROW') {
          p.torsoTilt = lerp(0.45, -0.35, gt);
          p.leadShoulder = lerp(1.2, 2.45, gt);
          p.leadElbow = 0.25;
          p.rearShoulder = lerp(1.1, 2.35, gt);
          p.rearElbow = 0.25;
        } else if (phase === 'MIDAIR_TELEPORT_BARRAGE') {
          const cyc = (gt * 6) % 1;
          const idx = Math.floor(gt * 6);
          const thrust = Math.sin(cyc * Math.PI);
          p.hipY = -62;
          p.torsoTilt = 0.24 + thrust * 0.15;
          if (idx % 2 === 0) {
            p.leadShoulder = lerp(0.75, 1.68, thrust);
            p.leadElbow = lerp(1.6, 0.08, thrust);
          } else {
            p.rearShoulder = lerp(0.7, 1.7, thrust);
            p.rearElbow = lerp(1.65, 0.08, thrust);
          }
        } else if (phase === 'MIDAIR_SLAM') {
          p.torsoTilt = 0.65;
          p.leadShoulder = lerp(2.3, 0.75, gt);
          p.leadElbow = 0.2;
          p.rearShoulder = lerp(2.2, 0.7, gt);
          p.rearElbow = 0.2;
        } else {
          // AXE_KICK finisher!
          if (gt < 0.42) {
            const lift = easeOutCubic(gt / 0.42);
            p.torsoTilt = lerp(0.1, -0.32, lift);
            p.leadHip = lerp(0.4, 2.65, lift);
            p.leadKnee = -0.15;
          } else {
            const chop = easeOutCubic((gt - 0.42) / 0.58);
            p.torsoTilt = lerp(-0.32, 0.48, chop);
            p.leadHip = lerp(2.65, 0.65, chop);
            p.leadKnee = -0.08;
          }
        }
      } else if (isBoneBreaker) {
        // SINISTER JUDGEMENT: face punch -> ricochet -> catch -> jump through roof into clouds -> slam down
        const gt =
          grapple && grapple.phaseDuration > 0
            ? clamp(grapple.timer / grapple.phaseDuration, 0, 1)
            : progress;
        const phase = grapple?.phase ?? 'SJ_UPPERCUT';

        if (phase === 'SJ_UPPERCUT') {
          // Sharp punch straight into opponent's face
          const punch = easeOutCubic(gt);
          p.hipY = -64;
          p.hipX += punch * 18;
          p.torsoTilt = lerp(-0.12, 0.28, punch);
          p.rearShoulder = lerp(0.45, 2.02, punch);
          p.rearElbow = lerp(1.55, 0.06, punch);
          p.leadShoulder = 0.72;
          p.leadElbow = 1.65;
        } else if (phase === 'SJ_RICOCHET') {
          // Poised ready to catch opponent flying back across the arena
          p.hipY = -56;
          p.torsoTilt = 0.12;
          p.leadShoulder = lerp(0.95, 1.56, gt);
          p.leadElbow = lerp(1.1, 0.32, gt);
          p.rearShoulder = lerp(0.75, 1.48, gt);
          p.rearElbow = lerp(1.2, 0.38, gt);
        } else if (phase === 'SJ_CATCH_HOLD') {
          // Catch opponent cleanly in both hands and coil to leap
          p.hipY = -46;
          p.torsoTilt = 0.12;
          p.leadHip = 0.85;
          p.leadKnee = -1.3;
          p.rearHip = -0.25;
          p.rearKnee = -1.15;
          p.leadShoulder = 1.62;
          p.leadElbow = 0.42;
          p.rearShoulder = 1.54;
          p.rearElbow = 0.48;
          p.squashX = 1.08;
          p.squashY = 0.91;
        } else if (phase === 'SJ_ROOF_ASCENT') {
          // Jumping high upward while grabbing opponent through the roof
          p.hipY = -64;
          p.torsoTilt = -0.14;
          p.leadHip = 0.68;
          p.leadKnee = -1.05;
          p.rearHip = -0.18;
          p.rearKnee = -0.75;
          p.leadShoulder = 2.08;
          p.leadElbow = 0.28;
          p.rearShoulder = 1.98;
          p.rearElbow = 0.32;
          p.squashX = 0.94;
          p.squashY = 1.07;
        } else if (phase === 'SJ_SKY_PEAK') {
          // In the clouds: hoist opponent high overhead ready to slam down
          p.hipY = -62;
          p.torsoTilt = lerp(-0.18, -0.32, gt);
          p.leadShoulder = lerp(2.08, 2.75, easeOutCubic(gt));
          p.leadElbow = 0.22;
          p.rearShoulder = lerp(1.98, 2.65, easeOutCubic(gt));
          p.rearElbow = 0.25;
        } else {
          // SJ_SKY_DROP: plummeting down to slam opponent hard into the mat
          p.hipY = -58;
          p.torsoTilt = lerp(-0.15, 0.68, easeOutCubic(gt));
          p.leadShoulder = lerp(2.55, 0.72, gt);
          p.leadElbow = 0.22;
          p.rearShoulder = lerp(2.45, 0.68, gt);
          p.rearElbow = 0.26;
        }
      } else if (isSkyAssassin) {
        // SNEAKISH DAGGER: rapid instant wrist-flick dagger throw
        const throwExt = strikeCurve(progress);
        p.torsoTilt = lerp(0.12, 0.36, Math.max(0, throwExt));
        p.hipX += throwExt * 12;
        p.leadShoulder = lerp(0.95, 1.72, Math.max(0, throwExt));
        p.leadElbow = lerp(1.5, 0.05, Math.max(0, throwExt));
        p.rearShoulder = -0.45;
        p.rearElbow = 1.35;
      } else if (isMomentumist) {
        // OBLITERATION RAM: rewind coil -> 6x ram charge -> run up -> moon launch -> lunar axe kick
        const gt =
          grapple && grapple.phaseDuration > 0
            ? clamp(grapple.timer / grapple.phaseDuration, 0, 1)
            : progress;
        const phase = grapple?.phase ?? 'OR_REWIND';
        if (phase === 'OR_REWIND') {
          p.hipY = -48;
          p.torsoTilt = lerp(0.1, -0.22, easeOutCubic(gt));
          p.leadHip = 0.78;
          p.leadKnee = -1.25;
          p.rearHip = -0.45;
          p.rearKnee = -0.95;
          p.leadShoulder = 1.15;
          p.leadElbow = 1.45;
          p.rearShoulder = -0.55;
          p.rearElbow = 1.35;
          p.squashX = 1.08;
          p.squashY = 0.92;
        } else if (phase === 'OR_RAM_CHARGE') {
          p.hipY = -52;
          p.torsoTilt = 0.84;
          p.headTilt = -0.42;
          p.leadShoulder = 1.52;
          p.leadElbow = 0.12;
          p.rearShoulder = -0.95;
          p.rearElbow = 0.25;
          p.leadHip = 0.72;
          p.leadKnee = -0.95;
          p.rearHip = -0.88;
          p.rearKnee = -0.35;
          p.squashX = 1.18;
          p.squashY = 0.86;
        } else if (phase === 'OR_RUN_UP') {
          const c = globalTime * 28;
          const s = Math.sin(c);
          p.torsoTilt = 0.45;
          p.leadHip = 0.2 + s * 0.75;
          p.leadKnee = -0.6;
          p.rearHip = -0.1 - s * 0.75;
          p.rearKnee = -0.6;
          p.leadShoulder = gt > 0.7 ? 2.45 : -0.2 + s * 0.85;
          p.leadElbow = gt > 0.7 ? 0.2 : 1.35;
        } else if (phase === 'OR_MOON_LAUNCH') {
          p.hipY = -60;
          p.torsoTilt = -0.22;
          p.leadHip = lerp(0.5, 2.35, gt);
          p.leadKnee = -0.22;
          p.leadShoulder = 2.05;
          p.leadElbow = 0.35;
        } else if (phase === 'OR_MOON_AXE_KICK') {
          if (gt < 0.35) {
            const lift = easeOutCubic(gt / 0.35);
            p.torsoTilt = lerp(-0.15, -0.34, lift);
            p.leadHip = lerp(1.5, 2.75, lift);
            p.leadKnee = -0.1;
          } else {
            const chop = easeOutCubic((gt - 0.35) / 0.65);
            p.torsoTilt = lerp(-0.34, 0.54, chop);
            p.leadHip = lerp(2.75, 0.68, chop);
            p.leadKnee = -0.06;
          }
        } else {
          p.torsoTilt = 0.32;
        }
      } else {
        // Karate ENRAGEMENT activation power-up stance
        const flare = Math.sin(progress * Math.PI);
        p.hipY = lerp(-64, -50, flare);
        p.torsoTilt = lerp(0.08, -0.2, flare);
        p.headTilt = lerp(0, -0.25, flare);
        p.leadShoulder = lerp(1.0, -0.45, flare);
        p.leadElbow = lerp(1.2, 1.85, flare);
        p.rearShoulder = lerp(0.7, -0.55, flare);
        p.rearElbow = lerp(1.3, 1.85, flare);
        p.leadHip = 0.65;
        p.leadKnee = -0.75;
        p.rearHip = -0.65;
        p.rearKnee = -0.75;
      }
      break;
    }
    case 'DODGE': {
      const curve = Math.sin(progress * Math.PI);
      p.hipY = lerp(base.hipY, -46, curve);
      p.torsoTilt = lerp(base.torsoTilt, 0.42, curve);
      p.leadHip = 0.72;
      p.leadKnee = -0.88;
      p.rearHip = -0.78;
      p.rearKnee = -0.42;
      break;
    }
    case 'HIT': {
      const recoil = Math.sin(progress * Math.PI);
      p.torsoTilt = -0.44 * recoil;
      p.headTilt = -0.5 * recoil;
      p.hipX = -12 * recoil;
      p.leadShoulder = 0.25;
      p.leadElbow = 0.9;
      p.rearShoulder = -0.45;
      p.rearElbow = 0.85;
      break;
    }
    case 'STUNNED': {
      if (isFloored) {
        const twitch = Math.sin(globalTime * 11) * 0.04;
        p.hipY = -14;
        p.hipX = -10;
        p.bodyRotate = -1.48 + twitch;
        p.leadShoulder = 0.25;
        p.leadElbow = 0.45;
        p.rearShoulder = -0.2;
        p.rearElbow = 0.5;
        p.leadHip = 0.15;
        p.leadKnee = -0.15;
        p.rearHip = -0.1;
        p.rearKnee = -0.12;
      } else {
        const sway = Math.sin(globalTime * 5.6);
        p.hipY = -58 + Math.abs(sway) * 4;
        p.torsoTilt = 0.26 + sway * 0.18;
        p.headTilt = 0.24 + sway * 0.24;
        p.leadShoulder = 0.35 + sway * 0.2;
        p.leadElbow = 0.85;
        p.rearShoulder = 0.25 - sway * 0.2;
        p.rearElbow = 0.95;
        p.leadHip = 0.38;
        p.leadKnee = -0.65;
        p.rearHip = -0.35;
        p.rearKnee = -0.55;
      }
      break;
    }
    case 'VICTORY': {
      const bounce = Math.abs(Math.sin(globalTime * 4.6));
      if (isBoxer || isWrestler || isBoneBreaker) {
        p.hipY = -65 - bounce * 8;
        p.torsoTilt = -0.12;
        p.headTilt = -0.14;
        p.leadShoulder = 2.65 + Math.sin(globalTime * 5) * 0.14;
        p.leadElbow = 0.45;
        p.rearShoulder = 2.55 - Math.sin(globalTime * 5) * 0.14;
        p.rearElbow = 0.5;
      } else {
        p.hipY = -65;
        p.torsoTilt = 0.04;
        p.headTilt = 0.08;
        p.leadShoulder = 1.18;
        p.leadElbow = 1.45;
        p.rearShoulder = 1.08;
        p.rearElbow = 1.55;
        p.leadHip = 0.18;
        p.leadKnee = -0.12;
        p.rearHip = -0.18;
        p.rearKnee = -0.12;
      }
      break;
    }
    case 'DEFEAT': {
      const fall = easeOutCubic(clamp(progress * 1.45, 0, 1));
      p.hipY = lerp(-64, -14, fall);
      p.hipX = lerp(0, -18, fall);
      p.bodyRotate = lerp(0, -1.42, fall);
      p.leadShoulder = lerp(0.5, 0.1, fall);
      p.leadElbow = 0.4;
      p.rearShoulder = lerp(0.2, -0.3, fall);
      p.rearElbow = 0.5;
      p.leadHip = lerp(0.3, 0.15, fall);
      p.leadKnee = lerp(-0.3, -0.1, fall);
      p.rearHip = lerp(-0.3, -0.05, fall);
      p.rearKnee = lerp(-0.3, -0.08, fall);
      break;
    }
  }

  return p;
}

export function getActiveLimbWorldPos(
  fighter: FighterState,
  globalTime: number,
  isKick: boolean
): { x: number; y: number } {
  const pose = computePose(
    fighter.animState,
    fighter.fighterClass,
    fighter.stateTime,
    fighter.stateDuration,
    fighter.subStep,
    globalTime,
    fighter.vy,
    fighter.knockoutCinematic.active ? fighter.knockoutCinematic.phase : undefined,
    fighter.grappleCinematic.active ? fighter.grappleCinematic : undefined,
    fighter.flooredTimer > 0
  );

  const hip: Vec2 = { x: pose.hipX, y: pose.hipY };
  const shoulder: Vec2 = {
    x: hip.x + Math.sin(pose.torsoTilt) * 44,
    y: hip.y - Math.cos(pose.torsoTilt) * 44,
  };

  if (isKick) {
    const knee: Vec2 = {
      x: hip.x + Math.sin(pose.leadHip) * 30,
      y: hip.y + Math.cos(pose.leadHip) * 30,
    };
    const foot: Vec2 = {
      x: knee.x + Math.sin(pose.leadHip + pose.leadKnee) * 32,
      y: knee.y + Math.cos(pose.leadHip + pose.leadKnee) * 32,
    };
    return {
      x: fighter.x + foot.x * fighter.facing * 1.15,
      y: fighter.y - foot.y * 1.15,
    };
  }

  const useRear =
    (fighter.animState === 'NORMAL_ATTACK' && fighter.subStep % 2 === 1) ||
    (fighter.animState === 'ABILITY_2' && fighter.fighterClass === 'boxer' && Math.floor((fighter.stateTime / fighter.stateDuration) * 3) % 2 === 1) ||
    (fighter.animState === 'ABILITY_3_EXECUTE' && fighter.fighterClass === 'boxer' && fighter.stateTime / fighter.stateDuration > 0.33) ||
    (fighter.animState === 'SPECIAL' && fighter.knockoutCinematic.phase === 'UPPERCUT_INTERCEPT');

  const sh = useRear ? pose.rearShoulder : pose.leadShoulder;
  const el = useRear ? pose.rearElbow : pose.leadElbow;
  const elbowX = shoulder.x + Math.sin(sh) * 26;
  const elbowY = shoulder.y + Math.cos(sh) * 26;
  const handX = elbowX + Math.sin(sh + el) * 25;
  const handY = elbowY + Math.cos(sh + el) * 25;

  return {
    x: fighter.x + handX * fighter.facing * 1.15,
    y: fighter.y - handY * 1.15,
  };
}

function drawStickSegment(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  thickness: number,
  fill: string | CanvasGradient,
  outline: string | CanvasGradient
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.strokeStyle = outline;
  ctx.lineWidth = thickness + 4.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.strokeStyle = fill;
  ctx.lineWidth = thickness;
  ctx.stroke();
  ctx.restore();
}

function drawFighterBody(
  ctx: CanvasRenderingContext2D,
  fighterClass: FighterClass,
  _teamColor: 'red' | 'blue',
  pose: PoseAngles,
  globalTime: number,
  animState: AnimState,
  enragedIntensity: number,
  alpha = 1,
  tintOverride?: string
): void {
  const isBoxer = fighterClass === 'boxer';
  const isWrestler = fighterClass === 'wrestler';
  const isBoneBreaker = fighterClass === 'bone_breaker';
  const isSkyAssassin = fighterClass === 'sky_assassin';
  const isMomentumist = fighterClass === 'momentumist';
  ctx.save();
  ctx.globalAlpha = alpha;

  let momentumGrad: CanvasGradient | null = null;
  let momentumRearGrad: CanvasGradient | null = null;
  if (isMomentumist && !tintOverride) {
    momentumGrad = ctx.createLinearGradient(0, -135, 0, 5);
    momentumGrad.addColorStop(0, '#2563EB');
    momentumGrad.addColorStop(0.45, '#1E3A8A');
    momentumGrad.addColorStop(1, '#070B14');

    momentumRearGrad = ctx.createLinearGradient(0, -135, 0, 5);
    momentumRearGrad.addColorStop(0, '#1D4ED8');
    momentumRearGrad.addColorStop(0.5, '#0F172A');
    momentumRearGrad.addColorStop(1, '#03060C');
  }

  // Boxer = Red, Karate = White, Wrestler = Blue, Bone Breaker = Black w/ White Eyes, Sky Assassin = Deep Purple w/ Black Eyes, Momentumist = Blue/Black Gradient w/ White Eyes
  const stickFill: string | CanvasGradient =
    tintOverride ??
    momentumGrad ??
    (isBoxer
      ? '#EF4444'
      : isWrestler
      ? '#3B82F6'
      : isBoneBreaker
      ? '#090C12'
      : isSkyAssassin
      ? '#6B21A8'
      : '#F8FAFC');
  const stickRear: string | CanvasGradient =
    tintOverride ??
    momentumRearGrad ??
    (isBoxer
      ? '#B91C1C'
      : isWrestler
      ? '#1D4ED8'
      : isBoneBreaker
      ? '#1A202C'
      : isSkyAssassin
      ? '#4C1D95'
      : '#CBD5E1');
  const outline =
    tintOverride ??
    (isBoneBreaker ? '#475569' : isSkyAssassin ? '#1E1035' : isMomentumist ? '#0F172A' : '#070B14');

  ctx.scale(pose.squashX, pose.squashY);
  if (pose.bodyRotate !== 0) {
    ctx.translate(pose.hipX, pose.hipY);
    ctx.rotate(pose.bodyRotate);
    ctx.translate(-pose.hipX, -pose.hipY);
  }

  const hip: Vec2 = { x: pose.hipX, y: pose.hipY };
  const shoulder: Vec2 = {
    x: hip.x + Math.sin(pose.torsoTilt) * 44,
    y: hip.y - Math.cos(pose.torsoTilt) * 44,
  };
  const head: Vec2 = {
    x: shoulder.x + Math.sin(pose.torsoTilt + pose.headTilt) * 20,
    y: shoulder.y - Math.cos(pose.torsoTilt + pose.headTilt) * 20,
  };

  const rearKnee: Vec2 = {
    x: hip.x + Math.sin(pose.rearHip) * 30,
    y: hip.y + Math.cos(pose.rearHip) * 30,
  };
  const rearFoot: Vec2 = {
    x: rearKnee.x + Math.sin(pose.rearHip + pose.rearKnee) * 32,
    y: rearKnee.y + Math.cos(pose.rearHip + pose.rearKnee) * 32,
  };
  const leadKnee: Vec2 = {
    x: hip.x + Math.sin(pose.leadHip) * 30,
    y: hip.y + Math.cos(pose.leadHip) * 30,
  };
  const leadFoot: Vec2 = {
    x: leadKnee.x + Math.sin(pose.leadHip + pose.leadKnee) * 32,
    y: leadKnee.y + Math.cos(pose.leadHip + pose.leadKnee) * 32,
  };

  const rearElbow: Vec2 = {
    x: shoulder.x + Math.sin(pose.rearShoulder) * 26,
    y: shoulder.y + Math.cos(pose.rearShoulder) * 26,
  };
  const rearHand: Vec2 = {
    x: rearElbow.x + Math.sin(pose.rearShoulder + pose.rearElbow) * 25,
    y: rearElbow.y + Math.cos(pose.rearShoulder + pose.rearElbow) * 25,
  };
  const leadElbow: Vec2 = {
    x: shoulder.x + Math.sin(pose.leadShoulder) * 26,
    y: shoulder.y + Math.cos(pose.leadShoulder) * 26,
  };
  const leadHand: Vec2 = {
    x: leadElbow.x + Math.sin(pose.leadShoulder + pose.leadElbow) * 25,
    y: leadElbow.y + Math.cos(pose.leadShoulder + pose.leadElbow) * 25,
  };

  // 1. Rear Arm
  drawStickSegment(ctx, shoulder.x, shoulder.y, rearElbow.x, rearElbow.y, 7.5, stickRear, outline);
  drawStickSegment(ctx, rearElbow.x, rearElbow.y, rearHand.x, rearHand.y, 7, stickRear, outline);
  if (isBoxer) {
    ctx.beginPath();
    ctx.arc(rearHand.x, rearHand.y, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = tintOverride ?? '#DC2626';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = outline;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(rearHand.x, rearHand.y, isWrestler ? 6.4 : 5.2, 0, Math.PI * 2);
    ctx.fillStyle = stickRear;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = outline;
    ctx.stroke();
  }

  // 2. Rear Leg
  drawStickSegment(ctx, hip.x, hip.y, rearKnee.x, rearKnee.y, 8.5, stickRear, outline);
  drawStickSegment(ctx, rearKnee.x, rearKnee.y, rearFoot.x, rearFoot.y, 7.5, stickRear, outline);
  drawStickSegment(ctx, rearFoot.x, rearFoot.y, rearFoot.x + 9, rearFoot.y + 1, 6, stickRear, outline);

  // 3. Stickman Torso Spine
  drawStickSegment(ctx, hip.x, hip.y, shoulder.x, shoulder.y, isWrestler ? 11 : 9.5, stickFill, outline);

  // Karate black belt sash or Wrestler championship belt accent
  if (fighterClass === 'karate' && !tintOverride) {
    const sashWave = Math.sin(globalTime * 7) * 5;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(hip.x - 6, hip.y - 3);
    ctx.lineTo(hip.x + 6, hip.y - 3);
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0F172A';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(hip.x, hip.y - 2);
    ctx.quadraticCurveTo(hip.x - 6, hip.y + 8, hip.x - 10 + sashWave * 0.4, hip.y + 16);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#0F172A';
    ctx.stroke();
    ctx.restore();
  } else if (isWrestler && !tintOverride) {
    ctx.save();
    ctx.fillStyle = '#1E3A8A';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(hip.x - 8.5, hip.y - 5, 17, 7, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(hip.x + 2, hip.y - 1.5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Lead Leg
  drawStickSegment(ctx, hip.x, hip.y, leadKnee.x, leadKnee.y, 8.5, stickFill, outline);
  drawStickSegment(ctx, leadKnee.x, leadKnee.y, leadFoot.x, leadFoot.y, 7.5, stickFill, outline);
  drawStickSegment(ctx, leadFoot.x, leadFoot.y, leadFoot.x + 10, leadFoot.y + 1, 6, stickFill, outline);

  // 5. Stickman Head
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(pose.torsoTilt + pose.headTilt);

  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fillStyle = stickFill;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = outline;
  ctx.stroke();

  if (!tintOverride) {
    // Karate headband on white stickman
    if (fighterClass === 'karate') {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-13.8, -7.5, 27.6, 4.2);

      const waveA = Math.sin(globalTime * 9.5) * 5;
      ctx.beginPath();
      ctx.moveTo(-13, -5.5);
      ctx.quadraticCurveTo(-26, -9 + waveA * 0.5, -36, -3 + waveA);
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0F172A';
      ctx.stroke();
    }

    // Minimal expressive stickman eyes (Bone Breaker & Momentumist = white eyes, Sky Assassin = black eyes)
    if (animState === 'HIT' || animState === 'DEFEAT') {
      ctx.strokeStyle = isSkyAssassin
        ? '#050508'
        : isBoxer || isWrestler || isBoneBreaker || isMomentumist
        ? '#FFFFFF'
        : '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, -2);
      ctx.lineTo(10, 2);
      ctx.moveTo(4, 2);
      ctx.lineTo(10, -2);
      ctx.stroke();
    } else if (isBoneBreaker || isMomentumist) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(6.8, -1.2, 3.3, 2.2, -0.18, 0, Math.PI * 2);
      ctx.fill();
    } else if (isSkyAssassin) {
      ctx.fillStyle = '#050508';
      ctx.beginPath();
      ctx.ellipse(6.8, -1.2, 3.4, 2.3, -0.22, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle =
        enragedIntensity > 0 ? '#FEF08A' : isBoxer || isWrestler ? '#FFFFFF' : '#0F172A';
      ctx.beginPath();
      ctx.arc(7, -1, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 6. Lead Arm
  drawStickSegment(ctx, shoulder.x, shoulder.y, leadElbow.x, leadElbow.y, 7.8, stickFill, outline);
  drawStickSegment(ctx, leadElbow.x, leadElbow.y, leadHand.x, leadHand.y, 7.2, stickFill, outline);

  if (isBoxer) {
    ctx.beginPath();
    ctx.arc(leadHand.x + 1, leadHand.y, 11.2, 0, Math.PI * 2);
    ctx.fillStyle = tintOverride ?? '#DC2626';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = outline;
    ctx.stroke();

    if (!tintOverride) {
      ctx.beginPath();
      ctx.arc(leadHand.x + 4, leadHand.y - 3, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#FCA5A5';
      ctx.fill();
    }
  } else if (pose.knifeHandOpen) {
    ctx.save();
    ctx.translate(leadHand.x, leadHand.y);
    ctx.rotate(pose.leadShoulder + pose.leadElbow - Math.PI / 2);
    ctx.beginPath();
    ctx.roundRect(-2, -4, 18, 8, 3);
    ctx.fillStyle = stickFill;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = outline;
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(leadHand.x, leadHand.y, isWrestler ? 6.6 : 5.5, 0, Math.PI * 2);
    ctx.fillStyle = stickFill;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = outline;
    ctx.stroke();
  }

  ctx.restore();
}

function drawEnragementAura(
  ctx: CanvasRenderingContext2D,
  globalTime: number,
  intensity: number
): void {
  ctx.save();
  const pulse = 0.88 + Math.sin(globalTime * 14) * 0.14;
  const gGrad = ctx.createRadialGradient(0, -4, 6, 0, -4, 66 * pulse);
  gGrad.addColorStop(0, `rgba(250, 204, 21, ${0.6 * intensity})`);
  gGrad.addColorStop(0.55, `rgba(239, 68, 68, ${0.38 * intensity})`);
  gGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = gGrad;
  ctx.beginPath();
  ctx.ellipse(0, -2, 66 * pulse, 17 * pulse, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let layer = 0; layer < 2; layer++) {
    const inner = layer === 1;
    const count = inner ? 7 : 10;
    ctx.beginPath();
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const angle = Math.PI + t * Math.PI;
      const bx = Math.cos(angle) * (inner ? 28 : 44);
      const hMod = Math.sin(t * Math.PI);
      const flick = Math.sin(globalTime * (inner ? 19 : 13) + i * 1.7) * 14;
      const fy = -10 - hMod * (inner ? 118 : 155) - flick;
      if (i === 0) ctx.moveTo(bx, 0);
      else {
        const pt = (i - 0.5) / count;
        const cx = Math.cos(Math.PI + pt * Math.PI) * (inner ? 35 : 50);
        ctx.quadraticCurveTo(cx, fy - 16, bx, fy);
      }
    }
    ctx.lineTo(inner ? 28 : 44, 0);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 0, 0, -165);
    if (inner) {
      grad.addColorStop(0, `rgba(254, 240, 138, ${0.48 * intensity})`);
      grad.addColorStop(0.65, `rgba(249, 115, 22, ${0.3 * intensity})`);
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    } else {
      grad.addColorStop(0, `rgba(239, 68, 68, ${0.5 * intensity})`);
      grad.addColorStop(0.65, `rgba(220, 38, 38, ${0.24 * intensity})`);
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.restore();
}

function drawBlackAura(
  ctx: CanvasRenderingContext2D,
  globalTime: number,
  intensity: number
): void {
  ctx.save();
  const pulse = 0.9 + Math.sin(globalTime * 15) * 0.12;
  const gGrad = ctx.createRadialGradient(0, -4, 6, 0, -4, 68 * pulse);
  gGrad.addColorStop(0, `rgba(2, 4, 9, ${0.85 * intensity})`);
  gGrad.addColorStop(0.6, `rgba(15, 23, 42, ${0.58 * intensity})`);
  gGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = gGrad;
  ctx.beginPath();
  ctx.ellipse(0, -2, 68 * pulse, 18 * pulse, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let layer = 0; layer < 2; layer++) {
    const inner = layer === 1;
    const count = inner ? 7 : 10;
    ctx.beginPath();
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const angle = Math.PI + t * Math.PI;
      const bx = Math.cos(angle) * (inner ? 26 : 44);
      const hMod = Math.sin(t * Math.PI);
      const flick = Math.sin(globalTime * (inner ? 18 : 12) + i * 1.9) * 14;
      const fy = -10 - hMod * (inner ? 114 : 152) - flick;
      if (i === 0) ctx.moveTo(bx, 0);
      else {
        const pt = (i - 0.5) / count;
        const cx = Math.cos(Math.PI + pt * Math.PI) * (inner ? 34 : 52);
        ctx.quadraticCurveTo(cx, fy - 14, bx, fy);
      }
    }
    ctx.lineTo(inner ? 26 : 44, 0);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 0, 0, -162);
    if (inner) {
      grad.addColorStop(0, `rgba(3, 6, 12, ${0.78 * intensity})`);
      grad.addColorStop(0.65, `rgba(30, 41, 59, ${0.5 * intensity})`);
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    } else {
      grad.addColorStop(0, `rgba(2, 4, 9, ${0.72 * intensity})`);
      grad.addColorStop(0.65, `rgba(71, 85, 105, ${0.26 * intensity})`);
      grad.addColorStop(1, 'rgba(71, 85, 105, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.restore();
}

function drawMomentumAura(
  ctx: CanvasRenderingContext2D,
  globalTime: number,
  intensity: number
): void {
  ctx.save();
  const pulse = 0.9 + Math.sin(globalTime * 16) * 0.14;
  const gGrad = ctx.createRadialGradient(0, -4, 6, 0, -4, 70 * pulse);
  gGrad.addColorStop(0, `rgba(2, 6, 23, ${0.86 * intensity})`);
  gGrad.addColorStop(0.5, `rgba(30, 58, 138, ${0.65 * intensity})`);
  gGrad.addColorStop(1, 'rgba(37, 99, 235, 0)');
  ctx.fillStyle = gGrad;
  ctx.beginPath();
  ctx.ellipse(0, -2, 70 * pulse, 18 * pulse, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let layer = 0; layer < 2; layer++) {
    const inner = layer === 1;
    const count = inner ? 7 : 10;
    ctx.beginPath();
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const angle = Math.PI + t * Math.PI;
      const bx = Math.cos(angle) * (inner ? 26 : 45);
      const hMod = Math.sin(t * Math.PI);
      const flick = Math.sin(globalTime * (inner ? 20 : 14) + i * 1.8) * 15;
      const fy = -10 - hMod * (inner ? 118 : 158) - flick;
      if (i === 0) ctx.moveTo(bx, 0);
      else {
        const pt = (i - 0.5) / count;
        const cx = Math.cos(Math.PI + pt * Math.PI) * (inner ? 35 : 54);
        ctx.quadraticCurveTo(cx, fy - 16, bx, fy);
      }
    }
    ctx.lineTo(inner ? 26 : 45, 0);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 0, 0, -166);
    if (inner) {
      grad.addColorStop(0, `rgba(37, 99, 235, ${0.62 * intensity})`);
      grad.addColorStop(0.65, `rgba(30, 58, 138, ${0.42 * intensity})`);
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    } else {
      grad.addColorStop(0, `rgba(2, 6, 23, ${0.84 * intensity})`);
      grad.addColorStop(0.65, `rgba(29, 78, 216, ${0.38 * intensity})`);
      grad.addColorStop(1, 'rgba(29, 78, 216, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.restore();
}

function drawStunOrbit(ctx: CanvasRenderingContext2D, globalTime: number): void {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const a = globalTime * 4.8 + (i * Math.PI * 2) / 3;
    const sx = Math.cos(a) * 26;
    const sy = -148 + Math.sin(a) * 7;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(globalTime * 5 + i);
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const r = k % 2 === 0 ? 7 : 3;
      const ka = (k * Math.PI) / 4;
      if (k === 0) ctx.moveTo(Math.cos(ka) * r, Math.sin(ka) * r);
      else ctx.lineTo(Math.cos(ka) * r, Math.sin(ka) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawGhost(
  ctx: CanvasRenderingContext2D,
  g: AfterimageGhost,
  fighterClass: FighterClass,
  teamColor: 'red' | 'blue',
  floorScreenY: number,
  globalTime: number
): void {
  ctx.save();
  ctx.translate(g.x, floorScreenY - g.y);
  ctx.scale(g.facing * 1.15, 1.15);
  const pose = computePose(g.state, fighterClass, g.stateTime, g.stateDuration, g.subStep, globalTime, 0);
  drawFighterBody(ctx, fighterClass, teamColor, pose, globalTime, g.state, 0, g.alpha, g.tint);
  ctx.restore();
}

export function renderFighter2D(
  ctx: CanvasRenderingContext2D,
  fighter: FighterState | ReplayFighterFrame,
  floorScreenY: number,
  globalTime: number,
  showYouIndicator = true,
  youSlot: 'p1' | 'p2' | 'p3' | 'p4' = 'p1'
): void {
  const teamColor: 'red' | 'blue' = fighter.fighterClass === 'boxer' ? 'red' : 'blue';

  for (const ghost of fighter.afterimages) {
    drawGhost(ctx, ghost, fighter.fighterClass, teamColor, floorScreenY, globalTime);
  }

  if (fighter.limbTrail.length > 1) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < fighter.limbTrail.length; i++) {
      const a = fighter.limbTrail[i - 1];
      const b = fighter.limbTrail[i];
      ctx.beginPath();
      ctx.moveTo(a.x, floorScreenY - a.y);
      ctx.lineTo(b.x, floorScreenY - b.y);
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = b.alpha * 0.72;
      ctx.lineWidth = b.width * (i / fighter.limbTrail.length);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Ground shadow
  if (!fighter.knockoutCinematic.active || fighter.knockoutCinematic.phase === 'RING_LANDING') {
    const hScale = clamp(1 - fighter.y / 320, 0.3, 1);
    ctx.save();
    ctx.fillStyle = `rgba(4, 7, 15, ${0.48 * hScale})`;
    ctx.beginPath();
    ctx.ellipse(fighter.x, floorScreenY + 4, 42 * hScale, 10 * hScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(fighter.x, floorScreenY - fighter.y);

  if (fighter.animState === 'VICTORY') {
    const spot = ctx.createLinearGradient(0, -340, 0, 10);
    spot.addColorStop(0, 'rgba(251, 191, 36, 0)');
    spot.addColorStop(0.5, 'rgba(251, 191, 36, 0.14)');
    spot.addColorStop(1, 'rgba(251, 191, 36, 0.28)');
    ctx.fillStyle = spot;
    ctx.beginPath();
    ctx.moveTo(-45, -340);
    ctx.lineTo(45, -340);
    ctx.lineTo(96, 10);
    ctx.lineTo(-96, 10);
    ctx.closePath();
    ctx.fill();
  }

  const enragedRatio = clamp(fighter.enragedTimer / 10, 0, 1);
  if (enragedRatio > 0 && fighter.animState !== 'DEFEAT') {
    drawEnragementAura(ctx, globalTime, Math.min(1, 0.55 + enragedRatio * 0.6));
  }

  const blackAuraRatio = clamp(fighter.blackAuraTimer / 2, 0, 1);
  if (blackAuraRatio > 0 && fighter.animState !== 'DEFEAT') {
    drawBlackAura(ctx, globalTime, Math.min(1, 0.6 + blackAuraRatio * 0.45));
  }

  const momentumAuraRatio = clamp(
    Math.max(fighter.chargeTimer / 5, fighter.treadmillSpeedTimer / 6),
    0,
    1
  );
  if (momentumAuraRatio > 0 && fighter.animState !== 'DEFEAT') {
    drawMomentumAura(ctx, globalTime, Math.min(1, 0.65 + momentumAuraRatio * 0.4));
  }

  if (fighter.animState === 'ABILITY_3_STANCE') {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -68, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (fighter.knockoutCinematic.active && fighter.knockoutCinematic.role === 'victim') {
    ctx.translate(0, -60);
    ctx.rotate(fighter.knockoutCinematic.spinAngle);
    ctx.translate(0, 60);
  } else if (fighter.grappleCinematic.active && fighter.grappleCinematic.role === 'victim') {
    ctx.translate(0, -48);
    ctx.rotate(fighter.grappleCinematic.spinAngle);
    ctx.translate(0, 48);
  }

  ctx.scale(fighter.facing * 1.15, 1.15);

  const pose = computePose(
    fighter.animState,
    fighter.fighterClass,
    fighter.stateTime,
    fighter.stateDuration,
    fighter.subStep,
    globalTime,
    fighter.vy,
    fighter.knockoutCinematic.active ? fighter.knockoutCinematic.phase : undefined,
    fighter.grappleCinematic.active ? fighter.grappleCinematic : undefined,
    fighter.flooredTimer > 0
  );

  drawFighterBody(
    ctx,
    fighter.fighterClass,
    teamColor,
    pose,
    globalTime,
    fighter.animState,
    enragedRatio,
    1,
    fighter.hitFlashTimer > 0 ? '#FFFFFF' : undefined
  );

  if (fighter.animState === 'BLOCK') {
    const shieldRatio = clamp(
      fighter.shieldHp / Math.max(1, fighter.maxShield),
      0,
      1
    );
    const arcColor =
      shieldRatio > 0.5
        ? 'rgba(56, 189, 248, 0.86)'
        : shieldRatio > 0.25
        ? 'rgba(251, 191, 36, 0.9)'
        : 'rgba(239, 68, 68, 0.94)';
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(16, -68, 42, -1.05, 1.05);
    ctx.stroke();

    if (shieldRatio > 0) {
      ctx.strokeStyle = arcColor;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(16, -68, 42, -1.05 * shieldRatio, 1.05 * shieldRatio);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();

  if (fighter.animState === 'STUNNED') {
    ctx.save();
    ctx.translate(fighter.x, floorScreenY - fighter.y);
    drawStunOrbit(ctx, globalTime);
    ctx.restore();
  }

  // Floating "YOU" indicator above local player
  if (showYouIndicator && fighter.slot === youSlot && fighter.animState !== 'DEFEAT') {
    const bob = Math.sin(globalTime * 4.5) * 3;
    const tagY =
      (fighter.animState === 'STUNNED' ? -186 : -168) + bob;
    ctx.save();
    ctx.translate(fighter.x, floorScreenY - fighter.y + tagY);
    ctx.font = '800 17px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#070B14';
    ctx.strokeText('YOU', 0, -8);
    ctx.fillStyle = '#FBBF24';
    ctx.fillText('YOU', 0, -8);

    // Downward pointer arrow
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.lineTo(6, -2);
    ctx.lineTo(0, 6);
    ctx.closePath();
    ctx.fillStyle = '#FBBF24';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#070B14';
    ctx.stroke();
    ctx.restore();
  }

  if (fighter.daggerBleedRemaining > 0 && fighter.animState !== 'DEFEAT') {
    ctx.save();
    ctx.translate(fighter.x, floorScreenY - fighter.y - 84);
    ctx.rotate(-0.45);
    ctx.fillStyle = '#C084FC';
    ctx.strokeStyle = '#070B14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-6, -4);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#581C87';
    ctx.fillRect(-13, -2, 7, 4);
    ctx.restore();
  }

  // Floor ring indicator matching Red Boxer / White Karate / Blue Wrestler / Black Bone Breaker / Purple Sky Assassin / Blue-Black Momentumist
  ctx.save();
  ctx.strokeStyle =
    fighter.fighterClass === 'boxer'
      ? 'rgba(239, 68, 68, 0.72)'
      : fighter.fighterClass === 'wrestler'
      ? 'rgba(59, 130, 246, 0.78)'
      : fighter.fighterClass === 'bone_breaker'
      ? 'rgba(148, 163, 184, 0.7)'
      : fighter.fighterClass === 'sky_assassin'
      ? 'rgba(168, 85, 247, 0.82)'
      : fighter.fighterClass === 'momentumist'
      ? 'rgba(37, 99, 235, 0.84)'
      : 'rgba(248, 250, 252, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(fighter.x, floorScreenY + 6, 30, 6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function renderPreviewFighter2D(
  ctx: CanvasRenderingContext2D,
  fighterClass: FighterClass,
  width: number,
  height: number,
  globalTime: number
): void {
  ctx.clearRect(0, 0, width, height);

  const bg = ctx.createRadialGradient(width / 2, height * 0.55, 12, width / 2, height * 0.55, width * 0.68);
  bg.addColorStop(
    0,
    fighterClass === 'boxer'
      ? 'rgba(239, 68, 68, 0.24)'
      : fighterClass === 'wrestler'
      ? 'rgba(59, 130, 246, 0.24)'
      : fighterClass === 'bone_breaker'
      ? 'rgba(148, 163, 184, 0.22)'
      : fighterClass === 'sky_assassin'
      ? 'rgba(147, 51, 234, 0.28)'
      : fighterClass === 'momentumist'
      ? 'rgba(37, 99, 235, 0.3)'
      : 'rgba(226, 232, 240, 0.2)'
  );
  bg.addColorStop(1, 'rgba(9, 13, 22, 0.95)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const floorY = height * 0.86;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(width / 2, floorY + 3, 44, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(width / 2, floorY);
  const scale = Math.min(width / 170, height / 175);
  ctx.scale(scale, scale);

  const cycle = globalTime % 4.4;
  let previewAnim: AnimState = 'IDLE';
  let sTime = cycle;
  let sDur = 1;
  if (cycle > 2.4 && cycle < 3.1) {
    previewAnim = 'ABILITY_1';
    sTime = cycle - 2.4;
    sDur = 0.7;
  } else if (cycle >= 3.1 && cycle < 3.8) {
    previewAnim = 'ABILITY_2';
    sTime = cycle - 3.1;
    sDur = 0.7;
  }

  if (fighterClass === 'momentumist' && cycle > 2.4) {
    drawMomentumAura(ctx, globalTime, 0.75);
  }

  const pose = computePose(previewAnim, fighterClass, sTime, sDur, 0, globalTime, 0);
  drawFighterBody(ctx, fighterClass, 'red', pose, globalTime, previewAnim, 0, 1);
  ctx.restore();
}
