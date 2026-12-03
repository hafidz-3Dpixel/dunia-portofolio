// Musik latar ambient santai, dibuat langsung dengan WebAudio (tanpa file audio).
// Mau pakai musik sendiri? Taruh file di public/musik.mp3 lalu ganti isi file ini
// dengan <audio> biasa. Browser hanya mengizinkan suara setelah ada klik pengguna.

const CHORDS = [
  [57, 60, 64, 67], // Am7
  [53, 57, 60, 64], // Fmaj7
  [48, 52, 55, 59], // Cmaj7
  [55, 59, 62, 65], // G6
];
const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);

export function createAudio() {
  let ctx = null;
  let master = null;
  let timer = null;
  let step = 0;
  let volume = 0.35;
  let on = true;
  let started = false;

  function playChord(time, notes) {
    const dur = 5.6;
    for (const n of notes) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      o.type = 'triangle';
      o.frequency.value = mtof(n);
      o.detune.value = (Math.random() - 0.5) * 8;
      f.type = 'lowpass';
      f.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.07, time + 1.4);
      g.gain.linearRampToValueAtTime(0.0001, time + dur);
      o.connect(f).connect(g).connect(master);
      o.start(time);
      o.stop(time + dur + 0.1);
    }
    // nada lembut di atas
    const bell = ctx.createOscillator();
    const bg = ctx.createGain();
    bell.type = 'sine';
    bell.frequency.value = mtof(notes[(step * 2) % notes.length] + 24);
    bg.gain.setValueAtTime(0.0001, time + 1.2);
    bg.gain.linearRampToValueAtTime(0.025, time + 1.35);
    bg.gain.exponentialRampToValueAtTime(0.0001, time + 3.4);
    bell.connect(bg).connect(master);
    bell.start(time + 1.2);
    bell.stop(time + 3.5);
  }

  function schedule() {
    playChord(ctx.currentTime + 0.05, CHORDS[step % CHORDS.length]);
    step++;
  }

  return {
    start() {
      if (started) {
        ctx?.resume?.();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = on ? volume : 0;
      master.connect(ctx.destination);
      started = true;
      schedule();
      timer = setInterval(schedule, 5000);
    },
    setVolume(v) {
      volume = v;
      if (master && on) master.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
    },
    setOn(v) {
      on = v;
      if (master) master.gain.setTargetAtTime(on ? volume : 0, ctx.currentTime, 0.08);
      if (on) ctx?.resume?.();
    },
    toggle() {
      this.setOn(!on);
      return on;
    },
    get isOn() {
      return on;
    },
    get volume() {
      return volume;
    },
    dispose() {
      clearInterval(timer);
      ctx?.close?.();
    },
  };
}
