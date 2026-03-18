// —— particles.js —————————————————————————————————————————
// Phase 7 — Particle Effects
// Exhaust smoke, dust kick-up, and boost flames.
// Uses Three.js Points (GPU instanced particles).
// ———————————————————————————————————————————————————————————

import * as THREE from 'three';

const PARTICLE_COUNT = 80;
const PARTICLE_LIFE  = 1.0;   // seconds

/**
 * Creates a particle emitter attached to a vehicle.
 *
 * @param {THREE.Scene} scene
 * @param {THREE.Color|number} color  Base colour (0x333333 for exhaust, etc.)
 * @returns {{ update(delta, vehiclePosition, vehicleSpeed, isBoosting) }}
 */
function createParticleSystem(scene, color = 0x555555) {
    const positions  = new Float32Array(PARTICLE_COUNT * 3);
    const velocities = new Float32Array(PARTICLE_COUNT * 3);
    const lifetimes  = new Float32Array(PARTICLE_COUNT);
    const sizes      = new Float32Array(PARTICLE_COUNT);

    // Initialise all particles as "dead" (lifetime ≤ 0)
    lifetimes.fill(0);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('size',     new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.PointsMaterial({
        color,
        size: 0.4,
        transparent: true,
        opacity: 0.6,
        sizeAttenuation: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    let _nextEmit = 0;
    const _emitInterval = 0.03;  // seconds between spawns

    function update(delta, worldPos, speed, isBoosting) {
        // —— Emit new particles ———————————————————————————————
        _nextEmit -= delta;
        if (_nextEmit <= 0 && speed > 1) {
            _nextEmit = _emitInterval / (isBoosting ? 3 : 1);  // emit faster when boosting

            // Find a dead particle to reuse
            for (let i = 0; i < PARTICLE_COUNT; i++) {
                if (lifetimes[i] <= 0) {
                    const i3 = i * 3;
                    positions[i3]     = worldPos.x + (Math.random() - 0.5) * 0.4;
                    positions[i3 + 1] = worldPos.y + 0.2;
                    positions[i3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.4;

                    velocities[i3]     = (Math.random() - 0.5) * 1.5;
                    velocities[i3 + 1] = 1.0 + Math.random() * 1.5;
                    velocities[i3 + 2] = (Math.random() - 0.5) * 1.5;

                    lifetimes[i] = PARTICLE_LIFE;
                    sizes[i]     = isBoosting ? 0.9 : 0.45;
                    break;
                }
            }
        }

        // —— Update living particles —————————————————————————
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            if (lifetimes[i] <= 0) {
                sizes[i] = 0;   // hide dead particles
                continue;
            }

            lifetimes[i] -= delta;

            const i3 = i * 3;
            positions[i3]     += velocities[i3]     * delta;
            positions[i3 + 1] += velocities[i3 + 1] * delta;
            positions[i3 + 2] += velocities[i3 + 2] * delta;

            // Fade size toward 0
            const lifeRatio = Math.max(lifetimes[i] / PARTICLE_LIFE, 0);
            sizes[i] = lifeRatio * (isBoosting ? 0.9 : 0.45);
        }

        geometry.attributes.position.needsUpdate = true;
        geometry.attributes.size.needsUpdate     = true;

        // Colour shift when boosting
        material.color.set(isBoosting ? 0xff8800 : color);
    }

    function destroy() {
        scene.remove(points);
        geometry.dispose();
        material.dispose();
    }

    return { update, destroy };
}

export { createParticleSystem };
