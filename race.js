import * as THREE from 'three';

const LAPS_TO_WIN = 3;
const CHECKPOINT_RADIUS = 16;

function createRaceState(checkpointPositions, raceConfig = {}, participantCount = 2) {
    const rules = raceConfig.rules || {};
    const modeId = raceConfig.id || raceConfig.modeId || 'circuit';

    return {
        modeId,
        modeName: raceConfig.name || 'Circuit',
        checkpoints: checkpointPositions,
        totalLaps: rules.laps || LAPS_TO_WIN,
        timeLimit: rules.timeLimit || 0,
        eliminationInterval: rules.eliminationInterval || 20,
        raceStartTime: 0,
        elapsed: 0,
        finished: false,
        winner: -1,
        nextEliminationAt: rules.eliminationInterval || 20,
        lastElimination: null,
        announcement: '',
        positions: Array.from({ length: participantCount }, (_, index) => index),
        players: Array.from({ length: participantCount }, () => newPlayerState()),
        rules,
    };
}

function newPlayerState() {
    return {
        currentCheckpoint: 0,
        lap: 0,
        lapTimes: [],
        lapStartTime: 0,
        raceTime: 0,
        finished: false,
        eliminated: false,
        speed: 0,
        boostAmount: 100,
        wrongWay: false,
        progressScore: 0,
        position: 1,
        bestLap: Infinity,
        battleScore: 0,
        finishPosition: null,
        distanceToNext: Infinity,
    };
}

function updateRace(state, vehicles, elapsed) {
    if (state.finished) return;
    state.elapsed = elapsed;

    for (let p = 0; p < vehicles.length; p++) {
        const ps = state.players[p];
        const vehicle = vehicles[p];
        if (!ps || !vehicle) continue;

        if (!ps.finished && !ps.eliminated) {
            updateCheckpointProgress(state, ps, vehicle, elapsed);
        }

        updateSpeed(ps, vehicle);
        updateWrongWay(state, ps, vehicle);
        ps.progressScore = computeProgressScore(state, ps, vehicle);
    }

    state.positions = rankParticipants(state, vehicles);
    state.positions.forEach((participantIndex, index) => {
        state.players[participantIndex].position = index + 1;
    });

    switch (state.modeId) {
    case 'checkpoint_rush':
        if (state.timeLimit > 0 && elapsed >= state.timeLimit) {
            finishRace(state);
        }
        break;
    case 'elimination':
        processElimination(state);
        break;
    case 'battle_race':
        if (state.players.some((player) => player.finished)) {
            finishRace(state);
        }
        break;
    default:
        if (state.players.some((player) => player.finished)) {
            finishRace(state);
        }
        break;
    }
}

function updateCheckpointProgress(state, playerState, vehicle, elapsed) {
    const checkpoints = state.checkpoints;
    if (!checkpoints.length) return;

    const pos = vehicle.chassisBody.position;
    const checkpoint = checkpoints[playerState.currentCheckpoint % checkpoints.length];
    const dx = pos.x - checkpoint.x;
    const dz = pos.z - checkpoint.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    playerState.distanceToNext = dist;

    if (dist < CHECKPOINT_RADIUS) {
        playerState.currentCheckpoint++;

        if (state.modeId === 'battle_race') {
            playerState.battleScore += state.rules.checkpointPoints || 1;
        }

        if (playerState.currentCheckpoint >= checkpoints.length) {
            playerState.currentCheckpoint = 0;
            playerState.lap++;

            const lapTime = elapsed - playerState.lapStartTime;
            playerState.lapTimes.push(lapTime);
            playerState.bestLap = Math.min(playerState.bestLap, lapTime);
            playerState.lapStartTime = elapsed;

            if (playerState.lap >= state.totalLaps && state.modeId !== 'checkpoint_rush') {
                playerState.finished = true;
                playerState.raceTime = elapsed;
            }
        }
    }
}

function updateSpeed(playerState, vehicle) {
    const vel = vehicle.chassisBody.velocity;
    playerState.speed = Math.sqrt(vel.x * vel.x + vel.z * vel.z) * 3.6;
}

function updateWrongWay(state, playerState, vehicle) {
    const checkpoints = state.checkpoints;
    if (checkpoints.length < 2) {
        playerState.wrongWay = false;
        return;
    }

    const cpCurrent = playerState.currentCheckpoint % checkpoints.length;
    const cpPrev = (cpCurrent - 1 + checkpoints.length) % checkpoints.length;
    const posCurrent = checkpoints[cpCurrent];
    const posPrev = checkpoints[cpPrev];

    const trackDirX = posCurrent.x - posPrev.x;
    const trackDirZ = posCurrent.z - posPrev.z;
    const trackLen = Math.max(Math.sqrt(trackDirX * trackDirX + trackDirZ * trackDirZ), 0.001);
    const tNX = trackDirX / trackLen;
    const tNZ = trackDirZ / trackLen;

    const q = vehicle.chassisMesh.quaternion;
    const carFwdX = 2 * (q.x * q.z + q.w * q.y);
    const carFwdZ = 1 - 2 * (q.x * q.x + q.y * q.y);
    const dot = carFwdX * tNX + carFwdZ * tNZ;

    playerState.wrongWay = dot < -0.5 && playerState.speed > 5;
}

function computeProgressScore(state, playerState, vehicle) {
    const checkpoints = state.checkpoints;
    const totalCheckpoints = checkpoints.length || 1;
    const pos = vehicle.chassisBody.position;
    const target = checkpoints[playerState.currentCheckpoint % totalCheckpoints];
    const prev = checkpoints[(playerState.currentCheckpoint - 1 + totalCheckpoints) % totalCheckpoints];
    const segmentLength = Math.max(target.distanceTo(prev), 0.001);
    const dist = Math.sqrt((pos.x - target.x) ** 2 + (pos.z - target.z) ** 2);
    const segmentProgress = THREE.MathUtils.clamp(1 - dist / segmentLength, 0, 1);

    const finishedBonus = playerState.finished ? 10000 - (playerState.raceTime || state.elapsed) : 0;
    const eliminatedPenalty = playerState.eliminated ? -1000 : 0;

    return (
        playerState.lap * totalCheckpoints +
        playerState.currentCheckpoint +
        segmentProgress +
        finishedBonus +
        eliminatedPenalty
    );
}

function rankParticipants(state) {
    const participantIndices = state.players.map((_, index) => index);

    participantIndices.sort((a, b) => {
        const pa = state.players[a];
        const pb = state.players[b];

        if (state.modeId === 'battle_race') {
            if (pb.battleScore !== pa.battleScore) return pb.battleScore - pa.battleScore;
        }

        if (pa.finished !== pb.finished) return pa.finished ? -1 : 1;
        if (pa.eliminated !== pb.eliminated) return pa.eliminated ? 1 : -1;

        if (state.modeId === 'time_trial' && pa.finished && pb.finished && pa.raceTime !== pb.raceTime) {
            return pa.raceTime - pb.raceTime;
        }

        return pb.progressScore - pa.progressScore;
    });

    return participantIndices;
}

function processElimination(state) {
    if (state.finished) return;
    if (state.elapsed < state.nextEliminationAt) return;

    const active = state.positions.filter((index) => !state.players[index].eliminated && !state.players[index].finished);
    if (active.length <= 1) {
        finishRace(state);
        return;
    }

    const eliminatedIndex = active[active.length - 1];
    state.players[eliminatedIndex].eliminated = true;
    state.players[eliminatedIndex].finishPosition = active.length;
    state.lastElimination = {
        participantIndex: eliminatedIndex,
        elapsed: state.elapsed,
    };
    state.announcement = `Participant ${eliminatedIndex + 1} eliminated`;
    state.nextEliminationAt += state.eliminationInterval;

    const remaining = state.positions.filter((index) => !state.players[index].eliminated);
    if (remaining.length <= 1) {
        finishRace(state);
    }
}

function finishRace(state) {
    state.positions = rankParticipants(state);
    state.finished = true;
    state.winner = state.positions[0] ?? -1;

    state.positions.forEach((participantIndex, index) => {
        const playerState = state.players[participantIndex];
        playerState.finishPosition = index + 1;
        if (!playerState.raceTime && state.modeId === 'checkpoint_rush') {
            playerState.raceTime = state.elapsed;
        } else if (!playerState.raceTime && !playerState.finished) {
            playerState.raceTime = state.elapsed;
        }
    });
}

function registerBoostPickup(state, participantIndex) {
    if (!state || state.modeId !== 'battle_race') return;
    const playerState = state.players[participantIndex];
    if (!playerState) return;
    playerState.battleScore += state.rules.boostPoints || 3;
}

function registerCollisionImpact(state, firstIndex, secondIndex, intensity = 1) {
    if (!state || state.modeId !== 'battle_race') return;
    const points = Math.round((state.rules.hitPoints || 8) * Math.min(1.5, Math.max(0.35, intensity / 12)));
    if (state.players[firstIndex]) state.players[firstIndex].battleScore += points;
    if (state.players[secondIndex]) state.players[secondIndex].battleScore += points;
}

export {
    CHECKPOINT_RADIUS,
    LAPS_TO_WIN,
    createRaceState,
    updateRace,
    registerBoostPickup,
    registerCollisionImpact,
};
