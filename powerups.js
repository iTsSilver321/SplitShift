// —— powerups.js ——————————————————————————————————————————
// Phase 7 — Power-Ups & Hazards
// Speed-boost pads and obstacle bumps placed along the track.
// ———————————————————————————————————————————————————————————

import * as THREE  from 'three';
import * as CANNON from 'cannon-es';

const BOOST_STRENGTH = 4000;
const HAZARD_IMPULSE = 2000;

const PAD_SIZE       = 6;
const PAD_HEIGHT     = 0.15;

/**
 * Creates boost pads and hazard obstacles along the track spline.
 *
 * @param {THREE.Scene}  scene
 * @param {THREE.CatmullRomCurve3} spline
 * @param {Function} onHitCallback Optional callback when a player hits a pad
 * @returns {{ boosts: BoostPad[], hazards: Hazard[], update(vehicles), destroy() }}
 */
function createPowerUps(scene, spline, onHitCallback) {
    const powerUpsGroup = new THREE.Group();
    scene.add(powerUpsGroup);

    const boosts  = [];

    // Place boosts at ~20%, 50%, 80% of the track
    for (const t of [0.2, 0.5, 0.8]) {
        boosts.push(_makeBoost(powerUpsGroup, spline, t));
    }

    // Cooldowns per player per pad (avoid re-triggering every frame)
    const cooldowns = new Map();

    function update(vehicles) {
        const now = performance.now();

        for (let p = 0; p < vehicles.length; p++) {
            const body = vehicles[p].chassisBody;
            const pos  = body.position;

            // Boosts
            for (let i = 0; i < boosts.length; i++) {
                const b   = boosts[i];
                const key = `b${i}_p${p}`;
                if (_near(pos, b.position, PAD_SIZE) && !_onCooldown(cooldowns, key, now)) {
                    cooldowns.set(key, now + 2000);
                    _flash(b.mesh);
                    if (onHitCallback) onHitCallback(p, 'boost');
                }
            }
        }

        // Animate boost pads (gentle bob)
        const t = now * 0.002;
        for (const b of boosts) {
            b.mesh.position.y = b.baseY + Math.sin(t + b.phase) * 0.15;
        }
    }

    function destroy() {
        scene.remove(powerUpsGroup);
    }

    return { boosts, update, destroy };
}

// —— Internal builders —————————————————————————————————————

function _makeBoost(powerUpsGroup, spline, t) {
    const pos = spline.getPointAt(t);
    const geo = new THREE.BoxGeometry(PAD_SIZE, PAD_HEIGHT, PAD_SIZE);
    const mat = new THREE.MeshStandardMaterial({
        color: 0x00ff88,
        emissive: 0x00ff88,
        emissiveIntensity: 0.4,
        flatShading: true,
        transparent: true,
        opacity: 0.8,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, pos.y + 0.1, pos.z);
    mesh.receiveShadow = true;
    powerUpsGroup.add(mesh);

    // Arrow indicator
    const arrowGeo = new THREE.ConeGeometry(0.6, 1.5, 4);
    const arrowMat = new THREE.MeshStandardMaterial({ color: 0x00ff88, emissive: 0x00ff88, emissiveIntensity: 0.6, flatShading: true });
    const arrow = new THREE.Mesh(arrowGeo, arrowMat);
    arrow.position.y = 1.5;
    arrow.castShadow = true;
    mesh.add(arrow);

    return { mesh, position: pos, baseY: pos.y + 0.1, phase: t * 20 };
}

// —— Utilities —————————————————————————————————————————————

function _near(a, b, radius) {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    return (dx * dx + dz * dz) < radius * radius;
}

function _onCooldown(map, key, now) {
    const until = map.get(key);
    return until && now < until;
}

function _flash(mesh) {
    const orig = mesh.material.emissiveIntensity;
    mesh.material.emissiveIntensity = 1.5;
    setTimeout(() => { mesh.material.emissiveIntensity = orig; }, 300);
}

export { createPowerUps };
