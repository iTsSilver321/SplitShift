// ─── physics.js ───────────────────────────────────────────
// Phase 2 — Physics Integration
// Sets up: cannon-es world, gravity, ground plane body, step function.
// ───────────────────────────────────────────────────────────

import * as CANNON from 'cannon-es';

// ── World ─────────────────────────────────────────────────
const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.82, 0),
});

// Broad-phase for faster collision detection
world.broadphase = new CANNON.SAPBroadphase(world);

// Allow bodies to sleep when at rest (big perf win)
world.allowSleep = true;

// ── Default Materials & Contact ───────────────────────────
const defaultMaterial = new CANNON.Material('default');
const defaultContact  = new CANNON.ContactMaterial(defaultMaterial, defaultMaterial, {
    friction:    0.3,
    restitution: 0.3,
});
world.addContactMaterial(defaultContact);
world.defaultContactMaterial = defaultContact;

// ── Ground Body ───────────────────────────────────────────
const groundBody = new CANNON.Body({
    type:     CANNON.Body.STATIC,
    shape:    new CANNON.Plane(),
    material: defaultMaterial,
});
// Rotate so the plane faces upward (cannon planes face +Z by default)
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
world.addBody(groundBody);

// ── Fixed-step physics ────────────────────────────────────
const FIXED_TIME_STEP = 1 / 60;
const MAX_SUB_STEPS   = 3;

function stepPhysics(delta) {
    world.step(FIXED_TIME_STEP, delta, MAX_SUB_STEPS);
}

// ── Exports ───────────────────────────────────────────────
export { world, groundBody, defaultMaterial, stepPhysics };
