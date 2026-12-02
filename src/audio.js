// All of the game's sound, synthesised with the Web Audio API, because no audio
// file ships with the project and none can be downloaded.
//
// The important sound is the stalker: a heavy footstep that grows louder and
// louder as it closes in, a heartbeat when it is near, and a screech for the
// jump scare. The context is created inside the Play tap, because a browser only
// allows sound to start from a touch.

export class AudioEngine {
  constructor() {
    this.context = null;
    this.master = null;
    this.noiseBuffer = null;
    this.drone = null;
  }

  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    const context = new AudioContextClass();
    this.context = context;

    this.master = context.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(context.destination);

    const length = Math.floor(context.sampleRate * 0.4);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
  }

  dispose() {
    this.stopDrone();
    this.stopRain();
    if (this.context) {
      this.context.close().catch(() => {});
      this.context = null;
      this.master = null;
    }
  }

  // A heavy step: a low thump under a crunch of grit. `volume` rises with
  // proximity, `pan` places it left or right, `muffled` is a step heard through
  // a safe house's wall.
  footstep(volume = 0.5, pan = 0, muffled = false) {
    const context = this.context;
    if (!context || !this.master) return;

    const time = context.currentTime;
    const loudness = Math.max(0.02, Math.min(1, volume));
    const panner = context.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.master);

    const thump = context.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(84, time);
    thump.frequency.exponentialRampToValueAtTime(34, time + 0.2);
    const thumpGain = context.createGain();
    thumpGain.gain.setValueAtTime(0.0001, time);
    thumpGain.gain.exponentialRampToValueAtTime(loudness * 0.9, time + 0.012);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.34);
    thump.connect(thumpGain).connect(panner);
    thump.start(time);
    thump.stop(time + 0.36);

    const noise = context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(muffled ? 190 : 420, time);
    filter.frequency.exponentialRampToValueAtTime(muffled ? 90 : 160, time + 0.16);
    const noiseGain = context.createGain();
    noiseGain.gain.setValueAtTime(loudness * (muffled ? 0.16 : 0.5), time);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    noise.connect(filter).connect(noiseGain).connect(panner);
    noise.start(time);
    noise.stop(time + 0.2);
  }

  heartbeat(intensity = 0.5) {
    const context = this.context;
    if (!context || !this.master) return;

    const time = context.currentTime;
    const strength = Math.max(0.05, Math.min(1, intensity));
    for (const [delay, scale] of [[0, 1], [0.22, 0.7]]) {
      const beat = context.createOscillator();
      beat.type = 'sine';
      beat.frequency.setValueAtTime(62, time + delay);
      beat.frequency.exponentialRampToValueAtTime(40, time + delay + 0.14);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, time + delay);
      gain.gain.exponentialRampToValueAtTime(0.42 * strength * scale, time + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + delay + 0.2);
      beat.connect(gain).connect(this.master);
      beat.start(time + delay);
      beat.stop(time + delay + 0.22);
    }
  }

  startDrone() {
    const context = this.context;
    if (!context || !this.master || this.drone) return;

    const gain = context.createGain();
    gain.gain.value = 0.0001;
    gain.connect(this.master);

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;

    const oscillators = [];
    for (const frequency of [55, 58.5, 82.5]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = frequency;
      oscillator.connect(filter);
      oscillator.start();
      oscillators.push(oscillator);
    }
    filter.connect(gain);
    this.drone = { gain, filter, oscillators };
  }

  updateDrone(level) {
    const context = this.context;
    if (!context || !this.drone) return;
    const clamped = Math.max(0, Math.min(1, level));
    this.drone.gain.gain.setTargetAtTime(clamped * 0.2 + 0.0001, context.currentTime, 0.25);
    this.drone.filter.frequency.setTargetAtTime(160 + clamped * 520, context.currentTime, 0.4);
  }

  stopDrone() {
    const context = this.context;
    if (!context || !this.drone) return;
    const drone = this.drone;
    this.drone = null;
    drone.gain.gain.setTargetAtTime(0.0001, context.currentTime, 0.25);
    window.setTimeout(() => {
      for (const oscillator of drone.oscillators) {
        try {
          oscillator.stop();
        } catch {
          // already stopped
        }
      }
      drone.gain.disconnect();
      drone.filter.disconnect();
    }, 700);
  }

  // The jump scare: a distorted scream, a wall of noise and a sub-bass boom all
  // at once. Deliberately unpleasant.
  screech() {
    const context = this.context;
    if (!context || !this.master) return;

    const time = context.currentTime;

    const screamGain = context.createGain();
    screamGain.gain.setValueAtTime(0.0001, time);
    screamGain.gain.exponentialRampToValueAtTime(0.8, time + 0.04);
    screamGain.gain.exponentialRampToValueAtTime(0.0001, time + 1.15);
    screamGain.connect(this.master);

    for (const [frequency, detune] of [[420, 0], [437, 12], [610, -19]]) {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(frequency, time);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.42, time + 1.1);
      oscillator.detune.value = detune;
      oscillator.connect(screamGain);
      oscillator.start(time);
      oscillator.stop(time + 1.2);
    }

    const noise = context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.8;
    band.frequency.setValueAtTime(2400, time);
    band.frequency.exponentialRampToValueAtTime(300, time + 0.9);
    const noiseGain = context.createGain();
    noiseGain.gain.setValueAtTime(0.0001, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.6, time + 0.03);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, time + 1);
    noise.connect(band).connect(noiseGain).connect(this.master);
    noise.start(time);
    noise.stop(time + 1.05);

    const boom = context.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(90, time);
    boom.frequency.exponentialRampToValueAtTime(30, time + 0.8);
    const boomGain = context.createGain();
    boomGain.gain.setValueAtTime(0.0001, time);
    boomGain.gain.exponentialRampToValueAtTime(0.9, time + 0.02);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.9);
    boom.connect(boomGain).connect(this.master);
    boom.start(time);
    boom.stop(time + 0.95);
  }

  // Rain has its own sound: a hiss of noise over the patter of drops on the
  // ground. It is one loop whose level and brightness follow how hard it falls,
  // so a shower that builds is heard building instead of switching on.
  updateRain(level) {
    const context = this.context;
    if (!context || !this.master) return;
    const clamped = Math.max(0, Math.min(1, level));

    if (clamped < 0.02) {
      this.stopRain();
      return;
    }

    if (!this.rain) {
      const noise = context.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;

      const patter = context.createBiquadFilter();
      patter.type = 'bandpass';
      patter.frequency.value = 2200;
      patter.Q.value = 0.5;

      const gain = context.createGain();
      gain.gain.value = 0.0001;

      noise.connect(patter).connect(gain).connect(this.master);
      noise.start();
      this.rain = { noise, patter, gain };
    }

    const time = context.currentTime;
    this.rain.gain.gain.setTargetAtTime(clamped * 0.3, time, 0.5);
    this.rain.patter.frequency.setTargetAtTime(1400 + clamped * 2200, time, 0.6);
    this.rain.patter.Q.setTargetAtTime(0.4 + clamped * 0.4, time, 0.6);
  }

  stopRain() {
    const context = this.context;
    const rain = this.rain;
    if (!rain || !context) {
      this.rain = null;
      return;
    }
    this.rain = null;
    rain.gain.gain.setTargetAtTime(0.0001, context.currentTime, 0.5);
    window.setTimeout(() => {
      // The context may have gone with the scene by now, so every stop and
      // every disconnect is one try: a closed context throws on both.
      try {
        rain.noise.stop();
        rain.noise.disconnect();
        rain.patter.disconnect();
        rain.gain.disconnect();
      } catch {
        // already stopped, or gone with its context
      }
    }, 2000);
  }

  // A strike of thunder: a crack that rips across, then the long rumble that
  // rolls away underneath it.
  thunder() {
    const context = this.context;
    if (!context || !this.master) return;

    const time = context.currentTime;

    const noise = context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, time);
    filter.frequency.exponentialRampToValueAtTime(140, time + 2.2);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.5, time + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 2.6);
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start(time);
    noise.stop(time + 2.7);

    const boom = context.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(72, time);
    boom.frequency.exponentialRampToValueAtTime(26, time + 1.9);
    const boomGain = context.createGain();
    boomGain.gain.setValueAtTime(0.0001, time);
    boomGain.gain.exponentialRampToValueAtTime(0.42, time + 0.07);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, time + 2.4);
    boom.connect(boomGain).connect(this.master);
    boom.start(time);
    boom.stop(time + 2.5);
  }

  // A sword crossing the air: a short hiss that sweeps from bright to dull.
  swoosh() {
    const context = this.context;
    if (!context || !this.master) return;

    const time = context.currentTime;
    const noise = context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(900, time);
    filter.frequency.exponentialRampToValueAtTime(2800, time + 0.16);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.3, time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start(time);
    noise.stop(time + 0.24);
  }

  // A lava pool burns: a hot hiss that spits as it takes the player, over a low
  // surge that says the rock under it is molten and not water.
  sizzle() {
    const context = this.context;
    if (!context || !this.master) return;

    const time = context.currentTime;

    const noise = context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(900, time);
    filter.frequency.exponentialRampToValueAtTime(3200, time + 0.3);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.45, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.36);
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start(time);
    noise.stop(time + 0.4);

    const surge = context.createOscillator();
    surge.type = 'sawtooth';
    surge.frequency.setValueAtTime(58, time);
    surge.frequency.exponentialRampToValueAtTime(38, time + 0.33);
    const surgeGain = context.createGain();
    surgeGain.gain.setValueAtTime(0.0001, time);
    surgeGain.gain.exponentialRampToValueAtTime(0.12, time + 0.03);
    surgeGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.35);
    surge.connect(surgeGain).connect(this.master);
    surge.start(time);
    surge.stop(time + 0.4);
  }

  dig() {
    const context = this.context;
    if (!context || !this.master) return;

    const time = context.currentTime;
    const noise = context.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, time);
    filter.frequency.exponentialRampToValueAtTime(260, time + 0.12);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.35, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start(time);
    noise.stop(time + 0.2);
  }

  place() {
    const context = this.context;
    if (!context || !this.master) return;

    const time = context.currentTime;
    const knock = context.createOscillator();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(260, time);
    knock.frequency.exponentialRampToValueAtTime(150, time + 0.09);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.22, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
    knock.connect(gain).connect(this.master);
    knock.start(time);
    knock.stop(time + 0.14);
  }

  craft() {
    const context = this.context;
    if (!context || !this.master) return;

    const time = context.currentTime;
    for (const [delay, frequency] of [[0, 660], [0.09, 880]]) {
      const tick = context.createOscillator();
      tick.type = 'square';
      tick.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, time + delay);
      gain.gain.exponentialRampToValueAtTime(0.07, time + delay + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + delay + 0.07);
      tick.connect(gain).connect(this.master);
      tick.start(time + delay);
      tick.stop(time + delay + 0.09);
    }
  }

  bounce() {
    const context = this.context;
    if (!context || !this.master) return;

    const time = context.currentTime;
    const spring = context.createOscillator();
    spring.type = 'triangle';
    spring.frequency.setValueAtTime(170, time);
    spring.frequency.exponentialRampToValueAtTime(620, time + 0.18);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.2, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);
    spring.connect(gain).connect(this.master);
    spring.start(time);
    spring.stop(time + 0.26);
  }

  grunt() {
    const context = this.context;
    if (!context || !this.master) return;

    const time = context.currentTime;
    const grunt = context.createOscillator();
    grunt.type = 'square';
    grunt.frequency.setValueAtTime(180, time);
    grunt.frequency.exponentialRampToValueAtTime(110, time + 0.16);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.1, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
    grunt.connect(filter).connect(gain).connect(this.master);
    grunt.start(time);
    grunt.stop(time + 0.25);
  }
}
