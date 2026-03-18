let audioContext = null;
let masterGain = null;
let engineOsc = null;
let engineGain = null;
let boostOsc = null;
let boostGain = null;
let compressor = null;
let masterVolume = 0.7;

function ensureAudio() {
    if (audioContext) return audioContext;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    audioContext = new AudioCtx();
    masterGain = audioContext.createGain();
    compressor = audioContext.createDynamicsCompressor();
    engineGain = audioContext.createGain();
    boostGain = audioContext.createGain();

    engineOsc = audioContext.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 90;

    boostOsc = audioContext.createOscillator();
    boostOsc.type = 'triangle';
    boostOsc.frequency.value = 200;

    engineGain.gain.value = 0.0001;
    boostGain.gain.value = 0.0001;
    masterGain.gain.value = masterVolume;

    engineOsc.connect(engineGain);
    boostOsc.connect(boostGain);
    engineGain.connect(compressor);
    boostGain.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(audioContext.destination);

    engineOsc.start();
    boostOsc.start();

    return audioContext;
}

async function primeAudio() {
    const ctx = ensureAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
        await ctx.resume();
    }
}

function setMasterVolume(value) {
    masterVolume = value;
    if (masterGain && audioContext) {
        masterGain.gain.setTargetAtTime(masterVolume, audioContext.currentTime, 0.05);
    }
}

function updateAudio(params = {}) {
    const ctx = ensureAudio();
    if (!ctx) return;

    const speed = params.speed || 0;
    const boost = !!params.boost;
    const raceActive = !!params.raceActive;
    const time = ctx.currentTime;

    const idleGain = raceActive ? 0.03 : 0.012;
    const targetEngineGain = idleGain + Math.min(speed / 260, 1) * 0.09;
    const targetFrequency = 70 + Math.min(speed, 240) * 1.5;

    engineOsc.frequency.setTargetAtTime(targetFrequency, time, 0.08);
    engineGain.gain.setTargetAtTime(targetEngineGain, time, 0.08);

    boostOsc.frequency.setTargetAtTime(boost ? 420 : 160, time, 0.05);
    boostGain.gain.setTargetAtTime(boost ? 0.045 : 0.0001, time, 0.03);
}

function playTone({ frequency = 440, duration = 0.12, type = 'square', gain = 0.06, slideTo = null }) {
    const ctx = ensureAudio();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    if (slideTo) {
        osc.frequency.linearRampToValueAtTime(slideTo, ctx.currentTime + duration);
    }

    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    osc.connect(amp);
    amp.connect(masterGain || ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
}

function playUiBlip() {
    playTone({ frequency: 580, duration: 0.08, type: 'square', gain: 0.035, slideTo: 820 });
}

function playCountdownCue(text) {
    if (text === 'GO!') {
        playTone({ frequency: 880, duration: 0.18, type: 'sawtooth', gain: 0.05, slideTo: 1120 });
    } else {
        playTone({ frequency: 320, duration: 0.11, type: 'square', gain: 0.045, slideTo: 260 });
    }
}

function playImpact(intensity = 1) {
    playTone({
        frequency: 90,
        duration: 0.14,
        type: 'sawtooth',
        gain: 0.035 * Math.min(2, intensity),
        slideTo: 45,
    });
}

function playReward() {
    playTone({ frequency: 660, duration: 0.16, type: 'triangle', gain: 0.05, slideTo: 990 });
    setTimeout(() => playTone({ frequency: 880, duration: 0.16, type: 'triangle', gain: 0.04, slideTo: 1180 }), 80);
}

function playFinish() {
    playTone({ frequency: 520, duration: 0.14, type: 'triangle', gain: 0.05, slideTo: 760 });
    setTimeout(() => playTone({ frequency: 760, duration: 0.18, type: 'triangle', gain: 0.05, slideTo: 1040 }), 120);
    setTimeout(() => playTone({ frequency: 1040, duration: 0.24, type: 'triangle', gain: 0.05, slideTo: 1320 }), 260);
}

export {
    primeAudio,
    setMasterVolume,
    updateAudio,
    playUiBlip,
    playCountdownCue,
    playImpact,
    playReward,
    playFinish,
};
