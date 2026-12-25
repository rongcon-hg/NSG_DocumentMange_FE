import { getThemeDecorationType } from "./seasonalEvents";

// Tần số nốt nhạc (Hz)
const NOTE = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0,
  R: 0,
};

// Giai điệu nhẹ nhàng (nốt, độ dài theo beat)
const MELODIES = {
  christmas: {
    label: "Giáng Sinh (Jingle Bells)",
    tempoMs: 320,
    notes: [
      ["E5", 1], ["E5", 1], ["E5", 2],
      ["E5", 1], ["E5", 1], ["E5", 2],
      ["E5", 1], ["G5", 1], ["C5", 1.5], ["D5", 0.5], ["E5", 3], ["R", 1],
      ["F5", 1], ["F5", 1], ["F5", 1.5], ["F5", 0.5],
      ["F5", 1], ["E5", 1], ["E5", 1], ["E5", 1],
      ["E5", 1], ["D5", 1], ["D5", 1], ["E5", 1], ["D5", 2], ["G5", 2],
    ],
  },
  tet: {
    label: "Nhạc Xuân Tết Việt",
    tempoMs: 300,
    notes: [
      ["C5", 1], ["D5", 1], ["E5", 1], ["G5", 1],
      ["A5", 1.5], ["G5", 0.5], ["E5", 2],
      ["D5", 1], ["E5", 1], ["G5", 1], ["E5", 1],
      ["D5", 1.5], ["C5", 0.5], ["A4", 2],
      ["C5", 1], ["D5", 1], ["E5", 1], ["G5", 1],
      ["E5", 1], ["D5", 1], ["C5", 2], ["R", 1],
    ],
  },
  new_year: {
    label: "Chào Năm Mới (Auld Lang Syne)",
    tempoMs: 380,
    notes: [
      ["G4", 1], ["C5", 1.5], ["C5", 0.5], ["C5", 1], ["E5", 1],
      ["D5", 1.5], ["C5", 0.5], ["D5", 1], ["E5", 1],
      ["C5", 1.5], ["C5", 0.5], ["E5", 1], ["G5", 1], ["A5", 3], ["R", 1],
    ],
  },
  floral: {
    label: "Giai điệu Sắc Xuân",
    tempoMs: 340,
    notes: [
      ["E5", 1], ["G5", 1], ["A5", 1], ["G5", 1],
      ["E5", 1], ["D5", 1], ["C5", 2],
      ["D5", 1], ["E5", 1], ["G5", 1], ["E5", 1],
      ["D5", 2], ["C5", 2], ["R", 1],
    ],
  },
  national: {
    label: "Giai điệu Tự Hào",
    tempoMs: 340,
    notes: [
      ["C5", 1.5], ["E5", 0.5], ["G5", 1.5], ["E5", 0.5],
      ["A5", 2], ["G5", 2],
      ["F5", 1], ["E5", 1], ["D5", 1], ["G5", 1],
      ["E5", 2], ["C5", 2], ["R", 1],
    ],
  },
  teachers: {
    label: "Giai điệu Tri Ân",
    tempoMs: 380,
    notes: [
      ["E5", 1], ["D5", 1], ["C5", 2],
      ["D5", 1], ["E5", 1], ["G5", 2],
      ["A5", 1], ["G5", 1], ["E5", 1], ["D5", 1],
      ["C5", 3], ["R", 1],
    ],
  },
  regular: {
    label: "Nhạc nhẹ thư giãn",
    tempoMs: 420,
    notes: [
      ["C5", 1], ["E5", 1], ["G5", 1], ["E5", 1],
      ["A4", 1], ["C5", 1], ["E5", 1], ["C5", 1],
      ["F4", 1], ["A4", 1], ["C5", 1], ["A4", 1],
      ["G4", 1], ["B4", 1], ["D5", 2], ["R", 1],
    ],
  },
};

class SeasonalMusicPlayer {
  constructor() {
    this.ctx = null;
    this.timerId = null;
    this.isPlaying = false;
    this.stepIndex = 0;
    this.currentThemeType = "regular";
  }

  resolveThemeType(presetKey) {
    return getThemeDecorationType(presetKey) || "regular";
  }

  getMelodyInfo(presetKey) {
    const type = this.resolveThemeType(presetKey);
    return MELODIES[type] || MELODIES.regular;
  }

  ensureContext() {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, durationSec) {
    if (!freq || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    // Nhạc hộp âm nhẹ nhàng, êm tai
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.15, durationSec * 0.92));

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec);
  }

  scheduleNext() {
    if (!this.isPlaying) return;
    const melody = MELODIES[this.currentThemeType] || MELODIES.regular;
    const [noteName, beats] = melody.notes[this.stepIndex % melody.notes.length];
    const stepMs = Math.max(120, melody.tempoMs * beats);
    const freq = NOTE[noteName] || 0;

    if (freq > 0) {
      this.playTone(freq, stepMs / 1000);
    }

    this.stepIndex = (this.stepIndex + 1) % melody.notes.length;
    this.timerId = window.setTimeout(() => this.scheduleNext(), stepMs);
  }

  start(presetKey) {
    const nextType = this.resolveThemeType(presetKey);
    const ctx = this.ensureContext();
    if (!ctx) return false;

    if (this.isPlaying && this.currentThemeType === nextType) {
      return true;
    }

    this.stop();
    this.currentThemeType = nextType;
    this.isPlaying = true;
    this.stepIndex = 0;
    this.scheduleNext();
    return true;
  }

  updateTheme(presetKey) {
    const nextType = this.resolveThemeType(presetKey);
    if (this.isPlaying && nextType !== this.currentThemeType) {
      this.start(presetKey);
    } else {
      this.currentThemeType = nextType;
    }
  }

  stop() {
    this.isPlaying = false;
    if (this.timerId) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }
}

export const seasonalMusicPlayer = new SeasonalMusicPlayer();
