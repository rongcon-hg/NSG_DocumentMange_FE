const STORAGE_KEY = "nsg_chat_sound_enabled";

let sharedAudioCtx = null;
let lastPlayedAt = 0;

const getAudioContext = () => {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
};

export const isChatSoundEnabled = () => {
  if (typeof localStorage === "undefined") return true;
  const val = localStorage.getItem(STORAGE_KEY);
  return val !== "false";
};

export const setChatSoundEnabled = (enabled) => {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
  }
};

/**
 * Mở khóa AudioContext sau tương tác đầu tiên của người dùng để tránh bị trình duyệt chặn autoplay
 */
export const initChatAudioUnlock = () => {
  if (typeof window === "undefined") return () => {};

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  };

  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });

  return () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
};

/**
 * Phát giai điệu nhạc thông báo nhẹ nhàng bằng Web Audio API
 */
const playMelodyChime = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    // Hợp âm E major arpeggio (E5 - G#5 - B5 - E6) êm dịu, dễ nhận biết
    const notes = [
      { freq: 659.25, delay: 0.0, duration: 0.22, gain: 0.14 },
      { freq: 830.61, delay: 0.11, duration: 0.22, gain: 0.14 },
      { freq: 987.77, delay: 0.22, duration: 0.24, gain: 0.15 },
      { freq: 1318.51, delay: 0.34, duration: 0.42, gain: 0.17 },
    ];

    notes.forEach(({ freq, delay, duration, gain }) => {
      const start = now + delay;
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gainNode = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);

      harmonic.type = "triangle";
      harmonic.frequency.setValueAtTime(freq * 2, start);

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.18, start);

      gainNode.gain.setValueAtTime(0.0001, start);
      gainNode.gain.exponentialRampToValueAtTime(gain, start + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gainNode);
      harmonic.connect(harmonicGain);
      harmonicGain.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(start);
      harmonic.start(start);
      osc.stop(start + duration + 0.02);
      harmonic.stop(start + duration + 0.02);
    });
  } catch {
    // Bỏ qua nếu trình duyệt không hỗ trợ Web Audio API
  }
};

/**
 * Đọc thông báo tiếng Việt "Có tin nhắn mới" bằng Web Speech API
 */
const speakNewMessagePrompt = () => {
  try {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    if (!synth) return;

    synth.cancel();

    const utterance = new SpeechSynthesisUtterance("Có tin nhắn mới");
    utterance.lang = "vi-VN";
    utterance.rate = 1.0;
    utterance.pitch = 1.05;
    utterance.volume = 1.0;

    const voices = synth.getVoices ? synth.getVoices() : [];
    const viVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith("vi"));
    if (viVoice) {
      utterance.voice = viVoice;
    }

    synth.speak(utterance);
  } catch {
    // Bỏ qua nếu trình duyệt chặn speechSynthesis
  }
};

/**
 * Phát tiếng nhạc kèm giọng thông báo "Có tin nhắn mới"
 */
export const playNewMessageSound = ({ force = false } = {}) => {
  if (!force && !isChatSoundEnabled()) return;

  const now = Date.now();
  if (!force && now - lastPlayedAt < 2500) return;
  lastPlayedAt = now;

  playMelodyChime();
  setTimeout(() => {
    speakNewMessagePrompt();
  }, 480);
};
