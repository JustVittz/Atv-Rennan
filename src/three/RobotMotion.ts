import * as THREE from 'three';

export type RobotMode =
  | 'typing'
  | 'notice'
  | 'greet'
  | 'attentive'
  | 'printing'
  | 'reading'
  | 'analyzing'
  | 'sad'
  | 'goodbye';

export interface ArmRig {
  side: -1 | 1;
  shoulder: THREE.Group;
  elbow: THREE.Group;
  hand: THREE.Group;
  target: THREE.Vector3;
  upperLength: number;
  lowerLength: number;
}

export interface RobotRig {
  body: THREE.Object3D;
  torso: THREE.Object3D;
  head: THREE.Object3D;
  arms: { left: ArmRig; right: ArmRig };
  eyeL: THREE.Object3D;
  eyeR: THREE.Object3D;
  browL: THREE.Object3D;
  browR: THREE.Object3D;
  antenna: THREE.Object3D;
}

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);
const ELBOW_POLES = {
  [-1]: new THREE.Vector3(-0.7, -0.9, -0.2).normalize(),
  [1]: new THREE.Vector3(0.7, -0.9, -0.2).normalize(),
};
const BLINK_INTERVALS = [3.8, 4.7, 3.4, 5.1, 4.2];
const BLINK_CLOSE = 0.075;
const BLINK_DURATION = 0.235;

const TYPING_POSE = {
  headYaw: 0.06,
  headPitch: 0.2,
  headRoll: 0,
  torsoYaw: 0,
  torsoPitch: 0.035,
  bodyY: 0,
  eyeWide: 0.96,
  eyeLift: -0.002,
  browRaise: 0.008,
  browTilt: 0.05,
  antennaSway: 0,
};
const POSE_KEYS = Object.keys(TYPING_POSE) as (keyof typeof TYPING_POSE)[];

export class RobotMotion {
  private elapsed = 0;
  private typingPhase = 0;
  private typingSpeed = 1;
  private motionScale = 1;
  private blinkIndex = 0;
  private nextBlinkAt = BLINK_INTERVALS[0];
  private openness = 1;
  private eyeSignal = 1.15;
  private coreSignal = 0.95;
  private lagYaw = TYPING_POSE.headYaw;
  private lagPitch = TYPING_POSE.headPitch;
  private readonly pose = { ...TYPING_POSE };
  private readonly target = { ...TYPING_POSE };
  private readonly leftTarget = new THREE.Vector3();
  private readonly rightTarget = new THREE.Vector3();
  private readonly leftVelocity = new THREE.Vector3();
  private readonly rightVelocity = new THREE.Vector3();
  private readonly armOffset = new THREE.Vector3();
  private readonly armStep = new THREE.Vector3();
  private readonly pointer = new THREE.Vector2();
  private readonly tracking = new THREE.Vector2();
  private readonly eyes;
  private readonly browLeftY: number;
  private readonly browRightY: number;
  private readonly shoulderPosition = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private readonly bendDirection = new THREE.Vector3();
  private readonly upperDirection = new THREE.Vector3();
  private readonly foreDirection = new THREE.Vector3();
  private readonly inverseTorso = new THREE.Quaternion();
  private readonly shoulderWorld = new THREE.Quaternion();
  private readonly forearmWorld = new THREE.Quaternion();

  constructor(private readonly rig: RobotRig) {
    this.eyes = [rig.eyeL, rig.eyeR].map((object) => ({
      object,
      x: object.position.x,
      y: object.position.y,
      scale: object.scale.clone(),
    }));
    this.browLeftY = rig.browL.position.y;
    this.browRightY = rig.browR.position.y;
    rig.arms.left.target.set(-0.165, 0.888, 0.5);
    rig.arms.right.target.set(0.125, 0.888, 0.5);
  }

  get blinkOpenness() { return this.openness; }
  get eyeIntensity() { return this.eyeSignal; }
  get coreIntensity() { return this.coreSignal; }

  setPointer(x: number, y: number, active: boolean) {
    this.pointer.set(active ? clamp(x, -1, 1) : 0, active ? clamp(y, -1, 1) : 0);
  }

  update(mode: RobotMode, modeTime: number, dt: number, reducedMotion: boolean) {
    this.elapsed += dt;
    this.motionScale = damp(this.motionScale, reducedMotion ? 0.25 : 1, 6, dt);
    this.typingSpeed = damp(this.typingSpeed, mode === 'analyzing' ? 1.7 : 1, 5, dt);
    this.typingPhase += this.typingSpeed * dt;

    const trackingWeight = mode === 'attentive' && !reducedMotion ? 1 : 0;
    this.tracking.x = damp(this.tracking.x, this.pointer.x * trackingWeight, 5, dt);
    this.tracking.y = damp(this.tracking.y, this.pointer.y * trackingWeight, 5, dt);

    const armSpeed = this.samplePose(mode, modeTime);
    for (const key of POSE_KEYS) {
      this.pose[key] = damp(this.pose[key], this.target[key], key === 'antennaSway' ? 4.2 : 7.5, dt);
    }

    const { torso, arms } = this.rig;
    this.moveHand(arms.left.target, this.leftTarget, this.leftVelocity, armSpeed, dt);
    this.moveHand(arms.right.target, this.rightTarget, this.rightVelocity, armSpeed, dt);
    this.applyPose(dt);

    torso.updateWorldMatrix(true, false);
    this.inverseTorso.setFromRotationMatrix(torso.matrixWorld).invert();
    this.solveArm(arms.left);
    this.solveArm(arms.right);
  }

  private samplePose(mode: RobotMode, modeTime: number) {
    const target = this.target;
    const t = this.elapsed;
    const amplitude = this.motionScale;
    target.headYaw = 0.06;
    target.headPitch = 0.16;
    target.headRoll = 0;
    target.torsoYaw = 0;
    target.torsoPitch = 0.025;
    target.bodyY = 0;
    target.eyeWide = 1;
    target.eyeLift = 0;
    target.browRaise = 0.012;
    target.browTilt = 0.02;
    target.antennaSway = 0;

    this.leftTarget.set(-0.165, 0.888, 0.5);
    this.rightTarget.set(0.125, 0.888, 0.5);

    switch (mode) {
      case 'typing':
      case 'analyzing': {
        const phase = this.typingPhase;
        const focused = mode === 'analyzing';
        target.headPitch = 0.2 + Math.sin(t * 2.1) * 0.014 * amplitude;
        target.headYaw = 0.06 + Math.sin(t * 0.7) * 0.038 * amplitude;
        target.eyeWide = focused ? 0.9 : 0.96;
        target.eyeLift = focused ? -0.006 : -0.002;
        target.browRaise = focused ? 0.004 : 0.008;
        target.browTilt = 0.05;
        target.torsoPitch = 0.035;
        this.leftTarget.set(
          -0.165 + Math.sin(phase * 11) * 0.011 * amplitude,
          0.888 + Math.sin(phase * 15) * 0.005 * amplitude,
          0.5 + Math.cos(phase * 9) * 0.009 * amplitude,
        );
        this.rightTarget.set(
          0.125 + Math.sin(phase * 12 + 1.8) * 0.011 * amplitude,
          0.888 + Math.cos(phase * 14 + 0.6) * 0.005 * amplitude,
          0.5 + Math.sin(phase * 10 + 2.4) * 0.009 * amplitude,
        );
        return 11;
      }
      case 'notice':
        target.headYaw = -0.28;
        target.headPitch = -0.02;
        target.headRoll = 0.02;
        target.torsoYaw = -0.03;
        target.torsoPitch = 0.015;
        target.eyeWide = 1.18;
        target.eyeLift = 0.008;
        target.browRaise = 0.034;
        target.browTilt = -0.02;
        target.antennaSway = 0.08;
        return 6;
      case 'greet':
      case 'goodbye': {
        const leaving = mode === 'goodbye';
        const soft = leaving ? 0.8 : 1;
        const settle = smoothstep(modeTime, leaving ? 1.6 : 1.35, leaving ? 2.32 : 1.9);
        const waveEnvelope = smoothstep(modeTime, 0.08, 0.45) * (1 - settle);
        const wave = Math.sin(modeTime * 9) * waveEnvelope * soft;
        target.headYaw = -0.24;
        target.headPitch = -0.01;
        target.headRoll = 0.05 + wave * 0.024;
        target.torsoYaw = -0.03;
        target.browRaise = 0.028;
        target.browTilt = -0.01;
        target.eyeWide = leaving ? 1.04 : 1.14;
        target.eyeLift = 0.006;
        this.leftTarget.set(-0.24, 0.835, 0.36);
        const lift = smoothstep(modeTime, 0, 0.4);
        this.rightTarget.set(
          lerp(lerp(0.18, 0.36, lift), leaving ? 0.125 : 0.24, settle) + wave * 0.064,
          lerp(lerp(0.89, 1.32 - (1 - soft) * 0.1, lift), leaving ? 0.888 : 0.835, settle)
            + Math.sin(modeTime * 9 + 1) * waveEnvelope * 0.02,
          lerp(lerp(0.5, 0.36, lift), leaving ? 0.5 : 0.36, settle),
        );
        return 7;
      }
      case 'attentive':
        target.headYaw = -0.3 + Math.sin(t * 0.8) * 0.026 * amplitude;
        target.headPitch = 0.01 + Math.sin(t * 1.2) * 0.012 * amplitude;
        target.headRoll = 0.03;
        target.torsoYaw = -0.02;
        target.browRaise = 0.018;
        target.eyeWide = 1.06;
        target.eyeLift = 0.002;
        this.leftTarget.set(-0.24, 0.835, 0.36);
        this.rightTarget.set(0.24, 0.835, 0.36);
        return 5;
      case 'printing':
        target.headYaw = 0.44;
        target.headPitch = 0.06;
        target.headRoll = -0.04;
        target.torsoYaw = 0.06;
        target.eyeLift = 0.004;
        target.browRaise = 0.022;
        this.leftTarget.set(-0.24, 0.835, 0.36);
        this.rightTarget.set(0.5, 0.95, 0.46);
        return 4;
      case 'reading':
        target.headPitch = 0.22;
        target.headYaw = -0.04 + Math.sin(t * 1.7) * 0.05 * amplitude;
        target.headRoll = -0.03;
        target.browRaise = 0.006;
        target.browTilt = 0.04;
        target.eyeWide = 0.94;
        target.eyeLift = -0.006;
        this.leftTarget.set(-0.19, 1, 0.46);
        this.rightTarget.set(0.19, 1, 0.46);
        return 6;
      case 'sad':
        target.headPitch = 0.3;
        target.headYaw = Math.sin(modeTime * 2.2) * 0.07 * amplitude;
        target.headRoll = Math.sin(modeTime * 2.2 + 0.6) * 0.04 * amplitude;
        target.torsoPitch = 0.1;
        target.bodyY = -0.006;
        target.eyeWide = 0.78;
        target.eyeLift = -0.014;
        target.browRaise = -0.006;
        target.browTilt = 0.22;
        this.leftTarget.set(-0.2, 0.72, 0.3);
        this.rightTarget.set(0.2, 0.72, 0.3);
        return 3.5;
    }
  }

  private applyPose(dt: number) {
    const { antenna, body, browL, browR, head, torso } = this.rig;
    const t = this.elapsed;
    const pose = this.pose;
    const amplitude = this.motionScale;
    const breath = (Math.sin(t * 1.7) + Math.sin(t * 3.4) * 0.16) * amplitude;
    const yaw = pose.headYaw + this.tracking.x * 0.18;
    const pitch = pose.headPitch - this.tracking.y * 0.11;
    this.lagYaw = damp(this.lagYaw, yaw, 4, dt);
    this.lagPitch = damp(this.lagPitch, pitch, 4, dt);

    head.rotation.set(pitch - breath * 0.009, yaw, pose.headRoll + Math.sin(t * 0.63) * 0.012 * amplitude);
    torso.rotation.set(pose.torsoPitch + breath * 0.014, pose.torsoYaw + this.tracking.x * 0.025, 0);
    body.position.y = pose.bodyY + breath * 0.008;
    antenna.rotation.set(
      Math.sin(t * 1.7 - 0.55) * 0.023 * amplitude - (pitch - this.lagPitch) * 0.45,
      0,
      pose.antennaSway + Math.sin(t * 2.05 - 0.65) * 0.027 * amplitude + (yaw - this.lagYaw) * 0.42,
    );

    this.updateBlink();
    for (const eye of this.eyes) {
      eye.object.scale.copy(eye.scale).multiplyScalar(pose.eyeWide);
      eye.object.scale.y *= this.openness;
      eye.object.position.x = eye.x + this.tracking.x * 0.009;
      eye.object.position.y = eye.y + pose.eyeLift + this.tracking.y * 0.006;
    }

    browL.position.y = this.browLeftY + pose.browRaise;
    browR.position.y = this.browRightY + pose.browRaise;
    browL.rotation.z = -0.04 + pose.browTilt;
    browR.rotation.z = 0.04 - pose.browTilt;

    const eyeTarget = 1.18 + (pose.eyeWide - 1) * 0.8 + Math.sin(t * 2.4) * 0.07 * amplitude;
    this.eyeSignal = eyeTarget * lerp(0.27, 1, this.openness);
    this.coreSignal = 0.98 + breath * 0.16 + (pose.eyeWide - 1) * 0.24;
  }

  private updateBlink() {
    if (this.elapsed >= this.nextBlinkAt + BLINK_DURATION) {
      this.blinkIndex = (this.blinkIndex + 1) % BLINK_INTERVALS.length;
      this.nextBlinkAt += BLINK_INTERVALS[this.blinkIndex];
    }

    const phase = this.elapsed - this.nextBlinkAt;
    const closed = smoothstep(phase, 0, BLINK_CLOSE) * (1 - smoothstep(phase, BLINK_CLOSE, BLINK_DURATION));
    this.openness = lerp(1, 0.08, closed);
  }

  private moveHand(position: THREE.Vector3, goal: THREE.Vector3, velocity: THREE.Vector3, speed: number, dt: number) {
    // A critically damped spring maintains hand velocity when the active pose changes.
    const response = speed * 1.8;
    const decay = Math.exp(-response * dt);
    const offset = this.armOffset.copy(position).sub(goal);
    const step = this.armStep.copy(velocity).addScaledVector(offset, response).multiplyScalar(dt);
    position.copy(offset).add(step).multiplyScalar(decay).add(goal);
    velocity.addScaledVector(step, -response).multiplyScalar(decay);
  }

  private solveArm(arm: ArmRig) {
    const { direction, bendDirection, upperDirection, foreDirection, shoulderWorld, forearmWorld } = this;
    const shoulderPosition = this.shoulderPosition.copy(arm.shoulder.position).applyMatrix4(this.rig.torso.matrixWorld);
    direction.copy(arm.target).sub(shoulderPosition);
    const targetDistance = direction.length();
    if (targetDistance > 1e-6) direction.multiplyScalar(1 / targetDistance);
    else direction.copy(FORWARD);

    const minReach = Math.max(0.12, Math.abs(arm.upperLength - arm.lowerLength) + 0.004);
    const maxReach = arm.upperLength + arm.lowerLength - 0.004;
    const distance = clamp(targetDistance, Math.min(minReach, maxReach), maxReach);
    const pole = ELBOW_POLES[arm.side];
    bendDirection.copy(pole).addScaledVector(direction, -pole.dot(direction));
    if (bendDirection.lengthSq() < 1e-5) {
      const fallback = Math.abs(direction.y) < 0.9 ? UP : FORWARD;
      bendDirection.copy(fallback).addScaledVector(direction, -fallback.dot(direction));
    }
    bendDirection.normalize();

    // The wrist and both segment directions share the same clamped target.
    const cosShoulder = clamp(
      (arm.upperLength ** 2 + distance ** 2 - arm.lowerLength ** 2) / (2 * arm.upperLength * distance),
      -1,
      1,
    );
    upperDirection.copy(direction).multiplyScalar(cosShoulder)
      .addScaledVector(bendDirection, Math.sqrt(1 - cosShoulder ** 2));
    foreDirection.copy(direction).multiplyScalar(distance)
      .addScaledVector(upperDirection, -arm.upperLength).normalize();

    shoulderWorld.setFromUnitVectors(DOWN, upperDirection);
    forearmWorld.setFromUnitVectors(DOWN, foreDirection);
    arm.shoulder.quaternion.copy(this.inverseTorso).multiply(shoulderWorld);
    arm.elbow.quaternion.copy(shoulderWorld.invert()).multiply(forearmWorld);
  }
}
