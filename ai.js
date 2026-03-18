import * as THREE from 'three';
import { ROAD_WIDTH } from './track.js';

const AI_COLORS = [0xff7a7a, 0xffc857, 0x59d4ff, 0xb28dff, 0x67e8a2, 0xff8cc6];
const AI_NAMES = [
    'Apex Nova',
    'Kade Volt',
    'Mira Flux',
    'Rook Vance',
    'Sable Kestrel',
    'Ion Mercer',
];

const PATH_SAMPLE_COUNT = 280;
const PATH_SEARCH_WINDOW = 28;
const TRACK_HALF_WIDTH = ROAD_WIDTH * 0.5;
const DRIVABLE_HALF_WIDTH = TRACK_HALF_WIDTH - 2.4;
const PATH_CACHE = new WeakMap();

function createAIDriver(index, difficulty = 0.9) {
    return {
        id: `ai-${index}`,
        name: AI_NAMES[index % AI_NAMES.length],
        color: AI_COLORS[index % AI_COLORS.length],
        difficulty,
        laneBias: (index % 2 === 0 ? -1 : 1) * (0.6 + index * 0.18),
        aggression: 0.82 + index * 0.04,
        preferredLookAhead: 0.95 + index * 0.06,
        lastPosition: new THREE.Vector3(),
        lastSampleIndex: -1,
        stuckTimer: 0,
        wrongWayTimer: 0,
        respawnCooldown: 0,
        reverseTimer: 0,
        steerMemory: 0,
        avoidanceSide: index % 2 === 0 ? -1 : 1,
    };
}

function updateAIDriver(driver, vehicleState, context) {
    const { delta, raceState, participantIndex, track, vehicles } = context;
    const playerState = raceState?.players?.[participantIndex];

    if (!vehicleState || !playerState || playerState.eliminated || playerState.finished || !track?.spline) {
        return idleControls();
    }

    const body = vehicleState.chassisBody;
    const position = new THREE.Vector3(body.position.x, body.position.y, body.position.z);
    const velocity = new THREE.Vector3(body.velocity.x, 0, body.velocity.z);
    const speed = playerState.speed || velocity.length() * 3.6;
    const path = getTrackPath(track.spline);

    if (driver.respawnCooldown > 0) driver.respawnCooldown -= delta;

    const nearestIndex = findNearestSampleIndex(path, position, driver.lastSampleIndex);
    driver.lastSampleIndex = nearestIndex;

    const nearestSample = path[nearestIndex];
    const nearFutureCurvature = sampleAheadCurvature(path, nearestIndex, 14, 42);
    const farFutureCurvature = sampleAheadCurvature(path, nearestIndex, 42, 84);
    const lookAheadSteps = computeLookAheadSteps(speed, driver, nearFutureCurvature);
    const lookIndex = wrapIndex(nearestIndex + lookAheadSteps, path.length);
    const lookSample = path[lookIndex];
    const apexIndex = wrapIndex(nearestIndex + Math.floor(lookAheadSteps * 1.8), path.length);
    const apexSample = path[apexIndex];

    const laneOffset = computeLaneOffset(driver, participantIndex, vehicleState, vehicles, nearestSample, speed);
    const desiredPoint = lookSample.point.clone()
        .add(lookSample.right.clone().multiplyScalar(laneOffset))
        .lerp(apexSample.point.clone().add(apexSample.right.clone().multiplyScalar(laneOffset * 0.7)), 0.25);

    const carQuaternion = new THREE.Quaternion(
        body.quaternion.x,
        body.quaternion.y,
        body.quaternion.z,
        body.quaternion.w,
    );
    const toTarget = desiredPoint.sub(position);
    const localTarget = toTarget.clone().applyQuaternion(carQuaternion.clone().invert());
    const targetAngle = Math.atan2(localTarget.x, Math.max(1.5, localTarget.z));

    const lateralOffset = computeLateralOffset(position, nearestSample);
    const headingError = signedHeadingError(carQuaternion, nearestSample.tangent);
    const recovery = computeRecovery(driver, delta, playerState, position, speed, localTarget, lateralOffset);

    if (recovery.mode === 'reverse') {
        return buildReverseControls(driver, targetAngle, recovery.hardRecover);
    }

    const targetSpeed = computeTargetSpeed(vehicleState.profile, driver, speed, nearFutureCurvature, farFutureCurvature, lateralOffset, headingError, recovery.hardRecover);
    const speedPlan = computeThrottleAndBrake(speed, targetSpeed, nearFutureCurvature, recovery.hardRecover);
    const steer = computeSteering(driver, targetAngle, headingError, lateralOffset, speed, recovery.hardRecover);
    const boost = shouldUseBoost(playerState, speed, targetSpeed, nearFutureCurvature, steer);

    const respawn = driver.respawnCooldown <= 0 && recovery.shouldRespawn;
    if (respawn) {
        driver.stuckTimer = 0;
        driver.wrongWayTimer = 0;
        driver.respawnCooldown = 3;
    }

    return {
        throttle: speedPlan.throttle,
        brake: speedPlan.brake,
        steer,
        boost,
        handbrake: speed > targetSpeed + 36 && Math.abs(steer) > 0.82 && nearFutureCurvature > 0.05,
        respawn,
        forward: speedPlan.throttle > 0.05,
        backward: false,
        left: steer > 0.12,
        right: steer < -0.12,
    };
}

function getTrackPath(spline) {
    if (PATH_CACHE.has(spline)) return PATH_CACHE.get(spline);

    const samples = [];
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < PATH_SAMPLE_COUNT; i++) {
        const t = i / PATH_SAMPLE_COUNT;
        const point = spline.getPointAt(t);
        const tangent = spline.getTangentAt(t).normalize();
        const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
        samples.push({
            index: i,
            t,
            point,
            tangent,
            right,
            curvature: 0,
        });
    }

    for (let i = 0; i < samples.length; i++) {
        const prev = samples[wrapIndex(i - 1, samples.length)];
        const current = samples[i];
        const next = samples[wrapIndex(i + 1, samples.length)];
        current.curvature = prev.tangent.angleTo(next.tangent);
    }

    PATH_CACHE.set(spline, samples);
    return samples;
}

function findNearestSampleIndex(path, position, lastIndex = -1) {
    let bestIndex = 0;
    let bestDistance = Infinity;

    if (lastIndex >= 0) {
        for (let offset = -PATH_SEARCH_WINDOW; offset <= PATH_SEARCH_WINDOW; offset++) {
            const candidateIndex = wrapIndex(lastIndex + offset, path.length);
            const dist = distanceSq2D(path[candidateIndex].point, position);
            if (dist < bestDistance) {
                bestDistance = dist;
                bestIndex = candidateIndex;
            }
        }
        return bestIndex;
    }

    for (let i = 0; i < path.length; i++) {
        const dist = distanceSq2D(path[i].point, position);
        if (dist < bestDistance) {
            bestDistance = dist;
            bestIndex = i;
        }
    }
    return bestIndex;
}

function computeLookAheadSteps(speed, driver, curvature) {
    const base = 10 + speed * 0.16 * driver.preferredLookAhead;
    const cornerPenalty = THREE.MathUtils.clamp(curvature * 180, 0, 10);
    return Math.round(THREE.MathUtils.clamp(base - cornerPenalty, 8, 36));
}

function sampleAheadCurvature(path, startIndex, fromOffset, toOffset) {
    let maxCurvature = 0;
    for (let i = fromOffset; i <= toOffset; i += 3) {
        maxCurvature = Math.max(maxCurvature, path[wrapIndex(startIndex + i, path.length)].curvature);
    }
    return maxCurvature;
}

function computeLaneOffset(driver, participantIndex, vehicleState, vehicles, nearestSample, speed) {
    const baseOffset = THREE.MathUtils.clamp(driver.laneBias, -1.8, 1.8);
    const avoidance = detectVehicleAhead(participantIndex, vehicleState, vehicles);
    let targetOffset = baseOffset;

    if (avoidance.blocked) {
        targetOffset += avoidance.side * THREE.MathUtils.clamp(2.1 + speed * 0.01, 2.1, 3.5);
    }

    const lateralOffset = computeLateralOffset(
        new THREE.Vector3(
            vehicleState.chassisBody.position.x,
            vehicleState.chassisBody.position.y,
            vehicleState.chassisBody.position.z,
        ),
        nearestSample,
    );

    if (Math.abs(lateralOffset) > DRIVABLE_HALF_WIDTH * 0.72) {
        targetOffset = 0;
    }

    return THREE.MathUtils.clamp(targetOffset, -DRIVABLE_HALF_WIDTH * 0.55, DRIVABLE_HALF_WIDTH * 0.55);
}

function detectVehicleAhead(participantIndex, vehicleState, vehicles) {
    const body = vehicleState.chassisBody;
    const carQuaternion = new THREE.Quaternion(
        body.quaternion.x,
        body.quaternion.y,
        body.quaternion.z,
        body.quaternion.w,
    );

    let nearestForward = Infinity;
    let side = 0;

    for (let i = 0; i < vehicles.length; i++) {
        if (i === participantIndex || !vehicles[i]) continue;
        const other = vehicles[i].chassisBody.position;
        const relative = new THREE.Vector3(other.x - body.position.x, 0, other.z - body.position.z)
            .applyQuaternion(carQuaternion.clone().invert());

        if (relative.z <= 0 || relative.z > 18) continue;
        if (Math.abs(relative.x) > 4.4) continue;
        if (relative.z < nearestForward) {
            nearestForward = relative.z;
            side = relative.x >= 0 ? -1 : 1;
        }
    }

    return {
        blocked: nearestForward < 14,
        side,
        distance: nearestForward,
    };
}

function computeRecovery(driver, delta, playerState, position, speed, localTarget, lateralOffset) {
    if (position.distanceToSquared(driver.lastPosition) < 0.3 && speed < 14) driver.stuckTimer += delta;
    else driver.stuckTimer = Math.max(0, driver.stuckTimer - delta * 0.75);
    driver.lastPosition.copy(position);

    if (playerState.wrongWay && speed < 40) driver.wrongWayTimer += delta;
    else driver.wrongWayTimer = Math.max(0, driver.wrongWayTimer - delta * 0.8);

    const facingWall = localTarget.z < 1.5 && Math.abs(localTarget.x) > 4;
    const veryWide = Math.abs(lateralOffset) > DRIVABLE_HALF_WIDTH * 1.02;
    const hardRecover = veryWide || driver.wrongWayTimer > 1.5 || Math.abs(localTarget.x) > 9;

    if (driver.reverseTimer > 0) {
        driver.reverseTimer -= delta;
        return {
            mode: 'reverse',
            hardRecover,
            shouldRespawn: false,
        };
    }

    if ((driver.stuckTimer > 1.4 && facingWall) || (driver.wrongWayTimer > 2.2 && speed < 20)) {
        driver.reverseTimer = hardRecover ? 1.25 : 0.7;
        return {
            mode: 'reverse',
            hardRecover,
            shouldRespawn: false,
        };
    }

    return {
        mode: 'drive',
        hardRecover,
        shouldRespawn: driver.stuckTimer > 4.6 || driver.wrongWayTimer > 5.2,
    };
}

function buildReverseControls(driver, targetAngle, hardRecover) {
    const reverseSteer = THREE.MathUtils.clamp(-Math.sign(targetAngle || driver.avoidanceSide) * (hardRecover ? 0.9 : 0.65), -1, 1);
    driver.steerMemory = reverseSteer;
    return {
        throttle: -0.78,
        brake: 0.15,
        steer: reverseSteer,
        boost: false,
        handbrake: false,
        respawn: false,
        forward: false,
        backward: true,
        left: reverseSteer > 0.12,
        right: reverseSteer < -0.12,
    };
}

function computeTargetSpeed(profile, driver, speed, nearCurvature, farCurvature, lateralOffset, headingError, hardRecover) {
    const profileTopSpeed = 108 + profile.maxForce * 0.06;
    const difficultyBonus = THREE.MathUtils.lerp(-6, 10, THREE.MathUtils.clamp(driver.difficulty, 0.6, 1.1));
    const curvature = Math.max(nearCurvature * 1.2, farCurvature * 0.75);
    const cornerPenalty = THREE.MathUtils.clamp(curvature * 1250, 0, 95);
    const lanePenalty = Math.max(0, Math.abs(lateralOffset) - DRIVABLE_HALF_WIDTH * 0.4) * 9;
    const headingPenalty = Math.abs(headingError) * 22;
    const recoveryPenalty = hardRecover ? 45 : 0;
    const target = profileTopSpeed + difficultyBonus - cornerPenalty - lanePenalty - headingPenalty - recoveryPenalty;
    return THREE.MathUtils.clamp(target, 42, profileTopSpeed + 12);
}

function computeThrottleAndBrake(speed, targetSpeed, curvature, hardRecover) {
    const speedError = targetSpeed - speed;

    if (hardRecover) {
        return {
            throttle: speed < targetSpeed - 10 ? 0.55 : 0.2,
            brake: speed > targetSpeed + 4 ? 0.55 : 0.15,
        };
    }

    if (speedError > 18) {
        return { throttle: 1, brake: 0 };
    }
    if (speedError > 6) {
        return { throttle: 0.82, brake: 0 };
    }
    if (speedError > -6) {
        return { throttle: THREE.MathUtils.clamp(0.42 - curvature * 3.5, 0.18, 0.58), brake: 0 };
    }
    if (speedError > -18) {
        return { throttle: 0.12, brake: 0.28 };
    }
    return { throttle: 0, brake: 0.58 };
}

function computeSteering(driver, targetAngle, headingError, lateralOffset, speed, hardRecover) {
    const targetSteer = THREE.MathUtils.clamp(
        targetAngle * 1.65 + headingError * 0.6 - (lateralOffset / Math.max(DRIVABLE_HALF_WIDTH, 1)) * 0.18,
        -1,
        1,
    );
    const steerResponse = hardRecover ? 0.32 : speed > 120 ? 0.18 : 0.24;
    driver.steerMemory = THREE.MathUtils.lerp(driver.steerMemory, targetSteer, steerResponse);
    return THREE.MathUtils.clamp(driver.steerMemory, -1, 1);
}

function shouldUseBoost(playerState, speed, targetSpeed, curvature, steer) {
    return (
        (playerState.boostAmount ?? 0) > 26 &&
        speed > 55 &&
        speed < targetSpeed + 10 &&
        curvature < 0.018 &&
        Math.abs(steer) < 0.16
    );
}

function computeLateralOffset(position, sample) {
    return new THREE.Vector3(position.x - sample.point.x, 0, position.z - sample.point.z).dot(sample.right);
}

function signedHeadingError(carQuaternion, targetTangent) {
    const carForward = new THREE.Vector3(0, 0, 1).applyQuaternion(carQuaternion).setY(0).normalize();
    const tangent = targetTangent.clone().setY(0).normalize();
    const cross = carForward.x * tangent.z - carForward.z * tangent.x;
    const dot = THREE.MathUtils.clamp(carForward.dot(tangent), -1, 1);
    return Math.atan2(cross, dot);
}

function wrapIndex(index, length) {
    return ((index % length) + length) % length;
}

function distanceSq2D(a, b) {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    return dx * dx + dz * dz;
}

function idleControls() {
    return {
        throttle: 0,
        brake: 1,
        steer: 0,
        boost: false,
        handbrake: false,
        respawn: false,
        forward: false,
        backward: false,
        left: false,
        right: false,
    };
}

export { AI_COLORS, AI_NAMES, createAIDriver, updateAIDriver };
