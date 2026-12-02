// All sound is synthesised with WebAudio: no audio files, no network.
// The context is created lazily on the first user gesture (the loop calls
// unlock() from a key or pointer handler); before that every play call is a
// no-op, so the deterministic screenshot scenes stay silent and side-effect
// free. M mutes the master gain.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let noiseBuffer = null;

  function ensureContext() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      const length = Math.floor(context.sampleRate * 0.5);
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  /** Call from a user gesture so the browser lets sound start. */
  function unlock() {
    if (ensureContext() && context.state === 'suspended') {
      context.resume().catch(() => {});
    }
  }

  function tone(freqStart, freqEnd, duration, type, volume, when = 0) {
    if (context === null || master === null || muted) return;
    try {
      const start = context.currentTime + when;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freqStart), start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      // A sound failing must never break the game.
    }
  }

  function noise(duration, volume, filterFreq, when = 0) {
    if (context === null || master === null || muted || noiseBuffer === null) return;
    try {
      const start = context.currentTime + when;
      const source = context.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = context.createGain();
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(start);
      source.stop(start + duration + 0.02);
    } catch {
      // A sound failing must never break the game.
    }
  }

  return {
    unlock,
    get isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master !== null) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    shoot() {
      tone(920, 240, 0.09, 'square', 0.11);
    },
    enemyShoot() {
      tone(300, 140, 0.14, 'sawtooth', 0.07);
    },
    explosion(big) {
      noise(big ? 0.5 : 0.28, big ? 0.5 : 0.3, big ? 900 : 1600);
      tone(big ? 160 : 220, 42, big ? 0.45 : 0.25, 'sine', 0.4);
    },
    hit() {
      noise(0.22, 0.4, 700);
      tone(180, 55, 0.3, 'sawtooth', 0.3);
    },
    pickup() {
      tone(660, 660, 0.07, 'sine', 0.16);
      tone(990, 990, 0.1, 'sine', 0.16, 0.07);
    },
    repair() {
      tone(520, 780, 0.12, 'sine', 0.18);
      tone(780, 1040, 0.14, 'sine', 0.18, 0.1);
    },
    overcharge() {
      tone(440, 1320, 0.22, 'sawtooth', 0.12);
    },
    dash() {
      noise(0.14, 0.2, 3200);
      tone(420, 900, 0.12, 'sine', 0.08);
    },
    waveHorn() {
      tone(196, 196, 0.28, 'sawtooth', 0.14);
      tone(294, 294, 0.28, 'sawtooth', 0.12, 0.02);
      tone(392, 392, 0.34, 'sawtooth', 0.1, 0.05);
    },
    waveClear() {
      tone(523, 523, 0.1, 'sine', 0.16);
      tone(659, 659, 0.1, 'sine', 0.16, 0.09);
      tone(784, 784, 0.18, 'sine', 0.16, 0.18);
    },
    gameOver() {
      tone(392, 392, 0.22, 'triangle', 0.2);
      tone(311, 311, 0.22, 'triangle', 0.2, 0.22);
      tone(233, 155, 0.5, 'triangle', 0.22, 0.44);
    },
  };
}
