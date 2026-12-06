// audio.js — all sound is synthesized with WebAudio; no audio files.
// One job: bleeps, pings and hums that make thrust, scans and discoveries
// land. Everything is created lazily on the first user gesture.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    thrustGain: null,
    thrustFilter: null,
    thrustSource: null,
  };

  function ensure() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return true;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = audio.muted ? 0 : 0.5;
      audio.master.connect(audio.ctx.destination);
      // Looping filtered noise for the engine hum.
      const len = audio.ctx.sampleRate * 1;
      const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      audio.thrustSource = audio.ctx.createBufferSource();
      audio.thrustSource.buffer = buffer;
      audio.thrustSource.loop = true;
      audio.thrustFilter = audio.ctx.createBiquadFilter();
      audio.thrustFilter.type = 'lowpass';
      audio.thrustFilter.frequency.value = 320;
      audio.thrustGain = audio.ctx.createGain();
      audio.thrustGain.gain.value = 0;
      audio.thrustSource.connect(audio.thrustFilter);
      audio.thrustFilter.connect(audio.thrustGain);
      audio.thrustGain.connect(audio.master);
      audio.thrustSource.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ensure()) return;
    const t0 = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ensure()) return;
    const t0 = audio.ctx.currentTime;
    const len = Math.floor(audio.ctx.sampleRate * dur);
    const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = audio.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    src.start(t0);
  }

  return {
    unlock() {
      ensure();
    },
    setThrust(on) {
      if (!ensure()) return;
      const target = on ? 0.16 : 0;
      audio.thrustGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.08);
    },
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
      return audio.muted;
    },
    scanStart() {
      tone(660, 0.18, 'sine', 0.25, 0, 990);
    },
    scanDone() {
      tone(880, 0.12, 'sine', 0.3);
      tone(1318, 0.2, 'sine', 0.3, 0.09);
    },
    discovery() {
      tone(523, 0.14, 'triangle', 0.32);
      tone(659, 0.14, 'triangle', 0.32, 0.1);
      tone(784, 0.22, 'triangle', 0.36, 0.2);
      tone(1046, 0.3, 'sine', 0.28, 0.3);
    },
    harvest() {
      tone(392, 0.1, 'square', 0.14);
      tone(523, 0.14, 'square', 0.14, 0.08);
    },
    dock() {
      tone(220, 0.16, 'square', 0.2, 0, 180);
      tone(330, 0.2, 'square', 0.18, 0.1);
    },
    sell() {
      tone(987, 0.1, 'sine', 0.28);
      tone(1318, 0.16, 'sine', 0.28, 0.08);
    },
    hit() {
      noiseBurst(0.25, 0.5, 500);
      tone(120, 0.22, 'sawtooth', 0.3, 0, 60);
    },
    alarm() {
      tone(440, 0.12, 'square', 0.16);
      tone(440, 0.12, 'square', 0.16, 0.18);
    },
    win() {
      const notes = [523, 659, 784, 1046, 1318];
      notes.forEach((n, i) => tone(n, 0.35, 'triangle', 0.3, i * 0.13));
    },
    lose() {
      tone(330, 0.5, 'sawtooth', 0.22, 0, 110);
      tone(220, 0.8, 'sawtooth', 0.2, 0.4, 55);
    },
  };
}
