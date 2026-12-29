import { getThemeDecorationType } from "./seasonalEvents";

// Tần số nốt nhạc (Hz)
const NOTE = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0,
  R: 0,
};

// Nguồn nhạc tiếng Việt có lời trực tiếp (HTTP 200, tự động fallback sang Web Audio nếu mạng chặn/offline)
const THEME_AUDIO_URLS = {
  tet: "https://ia800902.us.archive.org/7/items/ngay-tet-que-em-tam-ca-ao-trang-tet-viet-nct-choice-v.-a-playlist-nhac-cua-tui/Ng%C3%A0y%20T%E1%BA%BFt%20Qu%C3%AA%20Em%20-%20Tam%20Ca%20%C3%81o%20Tr%E1%BA%AFng%20-%20T%E1%BA%BFt%20Vi%E1%BB%87t-%20NCT%20Choice%20-%20V.A%20-%20Playlist%20NhacCuaTui.mp3",
  new_year: "https://ia800902.us.archive.org/7/items/ngay-tet-que-em-tam-ca-ao-trang-tet-viet-nct-choice-v.-a-playlist-nhac-cua-tui/Ng%C3%A0y%20T%E1%BA%BFt%20Qu%C3%AA%20Em%20-%20Tam%20Ca%20%C3%81o%20Tr%E1%BA%AFng%20-%20T%E1%BA%BFt%20Vi%E1%BB%87t-%20NCT%20Choice%20-%20V.A%20-%20Playlist%20NhacCuaTui.mp3",
  christmas: "https://dn721807.ca.archive.org/0/items/tncd-106-giang-sinh-dac-biet-don-ho/TNCD%20106%20-%20Giang%20Sinh%20Dac%20Biet%20-%20Don%20Ho/01.%20Lien%20Khuc%20Giang%20Sinh%20-%20Don%20Ho.mp3",
};

// Giai điệu nhẹ nhàng (nốt, độ dài theo beat) - dùng làm fallback hoặc cho các chủ đề khác
const MELODIES = {
  christmas: {
    label: "Giáng Sinh (Liên khúc Tiếng Việt)",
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
    label: "Ngày Tết Quê Em (Tiếng Việt)",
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
    label: "Chào Năm Mới (Ngày Tết Quê Em)",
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
    this.audio = null;
    this.fallbackTimerId = null;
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

    // Nhạc hộp âm nhẹ nhàng, rõ ràng, êm tai
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.18, durationSec * 0.92));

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

  startSynthLoop() {
    const ctx = this.ensureContext();
    if (!ctx || !this.isPlaying) return;
    this.stepIndex = 0;
    this.scheduleNext();
  }

  start(presetKey) {
    const nextType = this.resolveThemeType(presetKey);
    if (this.isPlaying && this.currentThemeType === nextType) {
      return true;
    }

    this.stop();
    this.currentThemeType = nextType;
    this.isPlaying = true;

    const audioUrl = THEME_AUDIO_URLS[nextType];
    if (audioUrl && typeof Audio !== "undefined") {
      try {
        const audio = new Audio(audioUrl);
        audio.loop = true;
        audio.volume = 0.45;
        audio.preload = "auto";
        this.audio = audio;

        const clearFallbackTimer = () => {
          if (this.fallbackTimerId) {
            window.clearTimeout(this.fallbackTimerId);
            this.fallbackTimerId = null;
          }
        };

        const handleFallback = () => {
          clearFallbackTimer();
          if (this.audio === audio && this.isPlaying) {
            try {
              audio.pause();
              audio.src = "";
            } catch {
              // ignore cleanup error
            }
            this.audio = null;
            this.startSynthLoop();
          }
        };

        audio.addEventListener("canplay", clearFallbackTimer, { once: true });
        audio.addEventListener("playing", clearFallbackTimer, { once: true });
        audio.addEventListener("error", handleFallback, { once: true });
        this.fallbackTimerId = window.setTimeout(handleFallback, 10000);

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(handleFallback);
        }
        return true;
      } catch {
        this.audio = null;
      }
    }

    this.startSynthLoop();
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
    if (this.fallbackTimerId) {
      window.clearTimeout(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.src = "";
      } catch {
        // ignore audio cleanup error
      }
      this.audio = null;
    }
    if (this.timerId) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }
}

export const seasonalMusicPlayer = new SeasonalMusicPlayer();
