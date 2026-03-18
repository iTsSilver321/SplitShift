// —— race.js ——————————————————————————————————————————————
// Phase 6 — Race Logic
// Checkpoints, lap counting, timers, win detection.
// ———————————————————————————————————————————————————————————

import * as THREE from 'three';

const LAPS_TO_WIN       = 3;
const CHECKPOINT_RADIUS = 16;   // how close the car must be to "hit" a checkpoint

/**
 * Creates the per-player race state tracker.
 *
 * @param {THREE.Vector3[]} checkpointPositions  Ordered positions around the track
 * @param {number} totalLaps
 * @returns {RaceState}
 */
function createRaceState(checkpointPositions, totalLaps = LAPS_TO_WIN) {
    return {
        checkpoints:      checkpointPositions,
        totalLaps,
        players: [
            _newPlayerState(),
            _newPlayerState(),
        ],
        raceStartTime: 0,
        finished:      false,
        winner:        -1,
    };
}

function _newPlayerState() {
    return {
        currentCheckpoint: 0,   // next checkpoint index the player must hit
        lap:               0,
        lapTimes:          [],
        lapStartTime:      0,
        raceTime:          0,
        finished:          false,
        speed:             0,
        boostAmount:       100, // 100% full
    };
}

/**
 * Call each frame during RACING state.
 *
 * @param {RaceState} state
 * @param {{ chassisBody }[]} vehicles  array of vehicle objects (one per player)
 * @param {number} elapsed   total seconds since race started
 */
function updateRace(state, vehicles, elapsed) {
    if (state.finished) return;

    for (let p = 0; p < 2; p++) {
        const ps  = state.players[p];
        if (ps.finished) continue;

        const pos = vehicles[p].chassisBody.position;
        const cp  = state.checkpoints[ps.currentCheckpoint];

        // Distance check (2D, ignoring Y to be forgiving on hills)
        const dx = pos.x - cp.x;
        const dz = pos.z - cp.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist < CHECKPOINT_RADIUS) {
            ps.currentCheckpoint++;

            // All checkpoints cleared → advance a lap
            if (ps.currentCheckpoint >= state.checkpoints.length) {
                ps.currentCheckpoint = 0;
                ps.lap++;

                const now = elapsed;
                ps.lapTimes.push(now - ps.lapStartTime);
                ps.lapStartTime = now;

                if (ps.lap >= state.totalLaps) {
                    ps.finished = true;
                    ps.raceTime = elapsed;
                    if (!state.finished) {
                        state.finished = true;
                        state.winner   = p;
                    }
                }
            }
        }

        // Speed (km/h approximation)
        const vel = vehicles[p].chassisBody.velocity;
        ps.speed = Math.sqrt(vel.x * vel.x + vel.z * vel.z) * 3.6;
        
        // Wrong Way Detection
        const cpTotal = state.checkpoints.length;
        const cpCurrent = ps.currentCheckpoint;
        const cpPrev = (cpCurrent - 1 + cpTotal) % cpTotal;
        
        const posCurrent = state.checkpoints[cpCurrent];
        const posPrev = state.checkpoints[cpPrev];
        
        // Direction of the track roughly between the previous and next checkpoint
        const trackDirX = posCurrent.x - posPrev.x;
        const trackDirZ = posCurrent.z - posPrev.z;
        const trackLen = Math.sqrt(trackDirX * trackDirX + trackDirZ * trackDirZ);
        const tNX = trackDirX / trackLen;
        const tNZ = trackDirZ / trackLen;
        
        // Car forward direction is local +Z
        // We get it efficiently from the quaternion
        const q = vehicles[p].chassisMesh.quaternion;
        const carFwdX = 2 * (q.x * q.z + q.w * q.y);
        const carFwdZ = 1 - 2 * (q.x * q.x + q.y * q.y);
        
        // Dot product
        const dot = carFwdX * tNX + carFwdZ * tNZ;
        
        // If moving backwards strongly (dot < -0.5) and driving fast enough to matter
        ps.wrongWay = (dot < -0.5 && ps.speed > 5);
    }
}

export { createRaceState, updateRace, LAPS_TO_WIN };
