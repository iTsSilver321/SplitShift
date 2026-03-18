// —— input.js —————————————————————————————————————————————
// Phase 3 — Input Handler
// Tracks pressed keys and exposes per-player control state.
// ———————————————————————————————————————————————————————————

const keys = {};

export const BINDINGS = {
    0: {
        forward: 'KeyW', backward: 'KeyS', left: 'KeyA', right: 'KeyD',
        boost: 'ShiftLeft', handbrake: 'Space', respawn: 'KeyR'
    },
    1: {
        forward: 'ArrowUp', backward: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
        boost: 'ControlRight', handbrake: 'ShiftRight', respawn: 'Backspace'
    }
};

window.addEventListener('keydown', (e) => {
    // Escape will toggle pause unless we are currently rebinding a key (handled in ui.js)
    if (e.code === 'Escape' && !window.uiIsListeningForKey) {
        if (typeof window.togglePause === 'function') window.togglePause();
    }
    keys[e.code] = true;
});
window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
});

// Track start button pressing to prevent 60-fps pause toggling
let gamepadStartPressed = [false, false];

/**
 * Returns the current control state for a player, pulling from Gamepad optionally.
 */
function getPlayerControls(playerIndex) {
    // 1. Try Gamepad first
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[playerIndex];
    if (pad && pad.connected) {
        // Pause binding (Start/Options button)
        const startBtn = pad.buttons[9]; 
        if (startBtn && startBtn.pressed) {
            if (!gamepadStartPressed[playerIndex]) {
                gamepadStartPressed[playerIndex] = true;
                if (typeof window.togglePause === 'function') window.togglePause();
            }
        } else {
            gamepadStartPressed[playerIndex] = false;
        }

        const leftX = pad.axes[0] || 0;
        const rightTrigger = pad.buttons[7] ? pad.buttons[7].value : 0;
        const leftTrigger = pad.buttons[6] ? pad.buttons[6].value : 0;
        
        return {
            forward:  rightTrigger > 0.1 || (pad.buttons[12] && pad.buttons[12].pressed),
            backward: leftTrigger > 0.1 || (pad.buttons[13] && pad.buttons[13].pressed),
            left:     leftX < -0.2 || (pad.buttons[14] && pad.buttons[14].pressed),
            right:    leftX > 0.2 || (pad.buttons[15] && pad.buttons[15].pressed),
            boost:    (pad.buttons[0] && pad.buttons[0].pressed) || (pad.buttons[5] && pad.buttons[5].pressed), // A or R1
            handbrake: (pad.buttons[1] && pad.buttons[1].pressed) || (pad.buttons[2] && pad.buttons[2].pressed) || (pad.buttons[4] && pad.buttons[4].pressed), // B or X or L1
            respawn:  pad.buttons[3] && pad.buttons[3].pressed // Y or Triangle
        };
    }

    // 2. Keyboard fallback
    const b = BINDINGS[playerIndex];
    return {
        forward:  !!keys[b.forward],
        backward: !!keys[b.backward],
        left:     !!keys[b.left],
        right:    !!keys[b.right],
        boost:    !!keys[b.boost],
        handbrake: !!keys[b.handbrake],
        respawn:  !!keys[b.respawn],
    };
}

export { getPlayerControls };
