// —— powerups.js ——————————————————————————————————————————
// Phase 7 — Power-Ups & Hazards
// Speed-boost pads and obstacle bumps placed along the track.
// ———————————————————————————————————————————————————————————

import * as THREE from 'three';

const PAD_SIZE       = 6;
const PAD_HEIGHT     = 0.15;

/**
 * Creates boost pads and hazard obstacles along the track spline.
 *
 * @param {THREE.Scene}  scene
 * @param {THREE.CatmullRomCurve3} spline
 * @param {Function} onHitCallback Optional callback when a participant hits a pad
 * @param {{ modeId?: string }} options
 * @returns {{ boosts: BoostPad[], hazards: Hazard[], update(vehicles), destroy() }}
 */
function createPowerUps(scene, spline, onHitCallback, options = {}) {
    const powerUpsGroup = new THREE.Group();
    scene.add(powerUpsGroup);

    const boosts = [];
    const hazards = [];
    const modeId = options.modeId || 'circuit';
    const boostPlacements = modeId === 'battle_race' ? [0.14, 0.34, 0.54, 0.74, 0.9] : [0.2, 0.5, 0.8];
    const hazardPlacements = modeId === 'battle_race' ? [0.25, 0.42, 0.67, 0.84] : [0.35, 0.7];

    for (const t of boostPlacements) {
        boosts.push(_makeBoost(powerUpsGroup, spline, t));
    }
    for (const t of hazardPlacements) {
        hazards.push(_makeHazard(powerUpsGroup, spline, t));
    }

    // Cooldowns per player per pad (avoid re-triggering every frame)
    const cooldowns = new Map();

    function update(vehicles) {
        const now = performance.now();

        for (let p = 0; p < vehicles.length; p++) {
            const body = vehicles[p].chassisBody;
            const pos  = body.position;

            for (let i = 0; i < boosts.length; i++) {
                const b   = boosts[i];
                const key = `b${i}_p${p}`;
                if (_near(pos, b.position, PAD_SIZE) && !_onCooldown(cooldowns, key, now)) {
                    cooldowns.set(key, now + 2000);
                    _flash(b.mesh);
                    if (onHitCallback) onHitCallback(p, 'boost');
                }
            }

            for (let i = 0; i < hazards.length; i++) {
                const h = hazards[i];
                const key = `h${i}_p${p}`;
                if (_near(pos, h.position, PAD_SIZE * 0.9) && !_onCooldown(cooldowns, key, now)) {
                    cooldowns.set(key, now + 2200);
                    _flash(h.mesh, 1.7);
                    _applyHazardImpulse(body, h.position);
                    if (onHitCallback) onHitCallback(p, 'hazard');
                }
            }
        }

        const t = now * 0.002;
        for (const b of boosts) {
            b.mesh.position.y = b.baseY + Math.sin(t + b.phase) * 0.15;
        }
        for (const h of hazards) {
            h.mesh.rotation.y += 0.03;
            h.mesh.position.y = h.baseY + Math.sin(t + h.phase) * 0.08;
        }
    }

    function destroy() {
        scene.remove(powerUpsGroup);
    }

    return { boosts, hazards, update, destroy };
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

function _makeHazard(powerUpsGroup, spline, t) {
    const pos = spline.getPointAt(t);
    const geo = new THREE.OctahedronGeometry(1.4, 0);
    const mat = new THREE.MeshStandardMaterial({
        color: 0xff6633,
        emissive: 0xff3300,
        emissiveIntensity: 0.55,
        flatShading: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, pos.y + 1.1, pos.z);
    mesh.castShadow = true;
    powerUpsGroup.add(mesh);

    const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.8, 0.18, 8, 16),
        new THREE.MeshStandardMaterial({
            color: 0xffaa66,
            emissive: 0xff7733,
            emissiveIntensity: 0.4,
            flatShading: true,
        }),
    );
    ring.rotation.x = Math.PI / 2;
    mesh.add(ring);

    return { mesh, position: pos, baseY: pos.y + 1.1, phase: t * 14 };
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

function _flash(mesh, emissive = 1.5) {
    const orig = mesh.material.emissiveIntensity;
    mesh.material.emissiveIntensity = emissive;
    setTimeout(() => { mesh.material.emissiveIntensity = orig; }, 300);
}

function _applyHazardImpulse(body, origin) {
    const away = new THREE.Vector3(body.position.x - origin.x, 0, body.position.z - origin.z);
    if (away.lengthSq() < 0.001) away.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    away.normalize().multiplyScalar(8);
    body.velocity.x += away.x;
    body.velocity.z += away.z;
    body.velocity.y += 2.5;
}

export { createPowerUps };
