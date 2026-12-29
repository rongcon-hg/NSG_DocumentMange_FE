import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { useTheme } from "../context/ThemeContext.jsx";
import {
  getCurrentSeasonalEvent,
  getThemeDecorationType,
  isFestiveThemePreset,
  isTetThemePreset,
} from "../utils/seasonalEvents.js";

const useSeasonalEffectsEnabled = () => {
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem("seasonal_effects_enabled") !== "false";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const onSync = (e) => {
      if (typeof e?.detail === "boolean") {
        setEnabled(e.detail);
      }
    };
    window.addEventListener("seasonal-effects-sync", onSync);
    return () => window.removeEventListener("seasonal-effects-sync", onSync);
  }, []);

  return enabled;
};

const LanternSvg = ({ size = 26, className = "" }) => (
  <svg
    width={size}
    height={size * 1.45}
    viewBox="0 0 36 52"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <line x1="18" y1="0" x2="18" y2="7" stroke="#FDE68A" strokeWidth="1.8" />
    <rect x="13" y="6" width="10" height="3.5" rx="1.5" fill="#F59E0B" />
    <ellipse cx="18" cy="22" rx="13" ry="13.5" fill="url(#tetLanternGrad)" stroke="#FBBF24" strokeWidth="1.4" />
    <ellipse cx="18" cy="22" rx="7" ry="13" stroke="#FDE68A" strokeWidth="0.9" strokeOpacity="0.65" />
    <line x1="18" y1="8.5" x2="18" y2="35.5" stroke="#FDE68A" strokeWidth="0.9" strokeOpacity="0.65" />
    <rect x="13" y="34" width="10" height="3.5" rx="1.5" fill="#F59E0B" />
    <line x1="15" y1="37.5" x2="14" y2="49" stroke="#FBBF24" strokeWidth="1.4" strokeLinecap="round" />
    <line x1="18" y1="37.5" x2="18" y2="51" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="21" y1="37.5" x2="22" y2="49" stroke="#FBBF24" strokeWidth="1.4" strokeLinecap="round" />
    <defs>
      <radialGradient id="tetLanternGrad" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(18 20) rotate(90) scale(14)">
        <stop stopColor="#EF4444" />
        <stop offset="1" stopColor="#991B1B" />
      </radialGradient>
    </defs>
  </svg>
);

LanternSvg.propTypes = {
  size: PropTypes.number,
  className: PropTypes.string,
};

const BlossomSvg = ({ size = 20, color = "#FBBF24", className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {[0, 72, 144, 216, 288].map((angle) => (
      <ellipse
        key={angle}
        cx="16"
        cy="8"
        rx="4.3"
        ry="6.5"
        fill={color}
        fillOpacity="0.92"
        transform={`rotate(${angle} 16 16)`}
      />
    ))}
    <circle cx="16" cy="16" r="3" fill="#B91C1C" />
    <circle cx="16" cy="16" r="1.4" fill="#FEF08A" />
  </svg>
);

BlossomSvg.propTypes = {
  size: PropTypes.number,
  color: PropTypes.string,
  className: PropTypes.string,
};

const SnowflakeSvg = ({ size = 18, className = "" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2V22M2 12H22M4.93 4.93L19.07 19.07M19.07 4.93L4.93 19.07"
      stroke="#E0F2FE"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <circle cx="12" cy="12" r="2.2" fill="#FFFFFF" />
  </svg>
);

SnowflakeSvg.propTypes = { size: PropTypes.number, className: PropTypes.string };

const StarSparkleSvg = ({ size = 18, color = "#FDE047", className = "" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2L14.3 9.2L22 12L14.3 14.8L12 22L9.7 14.8L2 12L9.7 9.2L12 2Z"
      fill={color}
      fillOpacity="0.92"
    />
  </svg>
);

StarSparkleSvg.propTypes = { size: PropTypes.number, color: PropTypes.string, className: PropTypes.string };

const FivePointStarSvg = ({ size = 20, color = "#FACC15", className = "" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2L14.9 8.6L22 9.3L16.6 14L18.2 21L12 17.3L5.8 21L7.4 14L2 9.3L9.1 8.6L12 2Z"
      fill={color}
      stroke="#FDE047"
      strokeWidth="0.6"
    />
  </svg>
);

FivePointStarSvg.propTypes = { size: PropTypes.number, color: PropTypes.string, className: PropTypes.string };

const VietnamFlagSvg = ({ size = 24, className = "" }) => (
  <svg
    width={size}
    height={Math.round(size * 0.67)}
    viewBox="0 0 30 20"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <rect x="0.5" y="0.5" width="29" height="19" rx="2" fill="#DA251D" stroke="#FDE047" strokeWidth="0.7" />
    <path
      d="M15 4.2L16.35 8.35H20.7L17.18 10.9L18.52 15.05L15 12.5L11.48 15.05L12.82 10.9L9.3 8.35H13.65L15 4.2Z"
      fill="#FFFF00"
    />
  </svg>
);

VietnamFlagSvg.propTypes = { size: PropTypes.number, className: PropTypes.string };

const PartyFlagSvg = ({ size = 24, className = "" }) => (
  <svg
    width={size}
    height={Math.round(size * 0.67)}
    viewBox="0 0 30 20"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <rect x="0.5" y="0.5" width="29" height="19" rx="2" fill="#DA251D" stroke="#FDE047" strokeWidth="0.7" />
    {/* Biểu tượng Búa Liềm vàng */}
    <path
      d="M16.2 5.2C18.6 6.2 19.7 8.9 18.6 11.4C17.8 13.2 15.8 14.3 13.7 14C12.7 13.8 11.8 13.3 11.2 12.6L12.4 11.6C12.9 12.1 13.5 12.4 14.1 12.5C15.4 12.7 16.7 11.9 17.2 10.7C17.8 9.2 17.2 7.5 15.8 6.6L16.2 5.2Z"
      fill="#FACC15"
    />
    <path
      d="M10.4 13.8L11.5 14.9L13.1 13.3L12 12.2L10.4 13.8Z"
      fill="#FACC15"
    />
    <path
      d="M12.3 7.5L13.7 6.1L15.4 7.8L14 9.2L12.3 7.5Z"
      fill="#FACC15"
    />
    <path
      d="M13.3 8.5L17.9 13.1L16.9 14.1L12.3 9.5L13.3 8.5Z"
      fill="#FACC15"
    />
  </svg>
);

PartyFlagSvg.propTypes = { size: PropTypes.number, className: PropTypes.string };

export const TetHeaderOverlay = ({ presetKey }) => {
  const { theme } = useTheme();
  const effectsEnabled = useSeasonalEffectsEnabled();
  const decoType = getThemeDecorationType(presetKey || theme?.preset);
  if (!effectsEnabled || !decoType) return null;

  const borderGradient =
    decoType === "christmas"
      ? "linear-gradient(90deg, transparent, #86efac, #fde68a, #fca5a5, transparent)"
      : decoType === "floral"
      ? "linear-gradient(90deg, transparent, #fbcfe8, #fde68a, #fbcfe8, transparent)"
      : "linear-gradient(90deg, transparent, #fbbf24, #fde68a, #fbbf24, transparent)";

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
      aria-hidden="true"
    >
      <div className="absolute bottom-0 left-0 right-0 h-[2px]" style={{ background: borderGradient }} />
      {decoType === "tet" && (
        <>
          <div className="hidden md:flex items-start gap-2 absolute top-0 left-[26%] opacity-90">
            <LanternSvg size={22} />
            <BlossomSvg size={18} color="#FDE047" className="mt-2" />
          </div>
          <div className="hidden lg:flex items-start gap-2 absolute top-0 right-[24%] opacity-90">
            <BlossomSvg size={16} color="#FBCFE8" className="mt-3" />
            <LanternSvg size={22} />
          </div>
        </>
      )}
      {decoType === "christmas" && (
        <>
          <div className="hidden md:flex items-center gap-3 absolute top-2 left-[28%] opacity-85">
            <SnowflakeSvg size={18} />
            <StarSparkleSvg size={16} color="#FDE047" />
          </div>
          <div className="hidden lg:flex items-center gap-3 absolute top-2 right-[25%] opacity-85">
            <StarSparkleSvg size={15} color="#FCA5A5" />
            <SnowflakeSvg size={20} />
          </div>
        </>
      )}
      {decoType === "floral" && (
        <>
          <BlossomSvg size={18} color="#FBCFE8" className="hidden md:block absolute top-2 left-[28%] opacity-85" />
          <BlossomSvg size={16} color="#F9A8D4" className="hidden lg:block absolute bottom-2 right-[26%] opacity-85" />
        </>
      )}
      {decoType === "national" && (
        <>
          <div className="hidden md:flex items-center gap-2.5 absolute top-2.5 left-[26%] opacity-90">
            <VietnamFlagSvg size={26} />
            <PartyFlagSvg size={26} />
            <FivePointStarSvg size={18} />
          </div>
          <div className="hidden lg:flex items-center gap-2.5 absolute top-2.5 right-[24%] opacity-90">
            <FivePointStarSvg size={16} />
            <PartyFlagSvg size={24} />
            <VietnamFlagSvg size={24} />
          </div>
        </>
      )}
      {(decoType === "new_year" || decoType === "teachers") && (
        <>
          <StarSparkleSvg size={18} color="#FDE047" className="hidden md:block absolute top-2 left-[28%] opacity-85" />
          <StarSparkleSvg size={15} color="#FBBF24" className="hidden lg:block absolute bottom-2 right-[26%] opacity-85" />
        </>
      )}
    </div>
  );
};

TetHeaderOverlay.propTypes = { presetKey: PropTypes.string };

export const TetSidebarOverlay = ({ presetKey }) => {
  const { theme } = useTheme();
  const effectsEnabled = useSeasonalEffectsEnabled();
  const decoType = getThemeDecorationType(presetKey || theme?.preset);
  if (!effectsEnabled || !decoType) return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
      aria-hidden="true"
    >
      {decoType === "tet" ? (
        <>
          <div className="absolute top-12 right-2 opacity-60">
            <LanternSvg size={20} />
          </div>
          <div className="absolute bottom-24 left-3 opacity-45">
            <BlossomSvg size={26} color="#FDE047" />
          </div>
          <div className="absolute bottom-14 right-4 opacity-40">
            <BlossomSvg size={20} color="#FBCFE8" />
          </div>
        </>
      ) : decoType === "christmas" ? (
        <>
          <SnowflakeSvg size={22} className="absolute top-14 right-3 opacity-55" />
          <SnowflakeSvg size={16} className="absolute bottom-24 left-4 opacity-40" />
          <StarSparkleSvg size={18} color="#FDE047" className="absolute bottom-14 right-4 opacity-50" />
        </>
      ) : decoType === "floral" ? (
        <>
          <BlossomSvg size={24} color="#FBCFE8" className="absolute top-14 right-3 opacity-55" />
          <BlossomSvg size={20} color="#F9A8D4" className="absolute bottom-20 left-4 opacity-45" />
        </>
      ) : decoType === "national" ? (
        <>
          <VietnamFlagSvg size={24} className="absolute top-14 right-3 opacity-60" />
          <PartyFlagSvg size={24} className="absolute bottom-24 left-4 opacity-55" />
          <FivePointStarSvg size={18} className="absolute bottom-14 right-4 opacity-60" />
        </>
      ) : (
        <>
          <StarSparkleSvg size={20} color="#FDE047" className="absolute top-14 right-3 opacity-55" />
          <StarSparkleSvg size={16} color="#FBBF24" className="absolute bottom-20 left-4 opacity-40" />
        </>
      )}
    </div>
  );
};

TetSidebarOverlay.propTypes = { presetKey: PropTypes.string };

export const TetMembersBanner = ({ currentPreset, onApplyTetPreset }) => {
  const event = getCurrentSeasonalEvent(new Date());
  const isSuggestedActive = currentPreset === event.suggestedPreset;
  const showTetOrnaments = event.themeType === "tet" || isTetThemePreset(currentPreset);

  return (
    <div
      className="relative overflow-hidden rounded-2xl mb-6 p-5 sm:p-6 text-white shadow-md border border-white/25"
      style={{ background: event.gradient }}
    >
      {/* Decorative ornaments */}
      {showTetOrnaments ? (
        <>
          <div className="pointer-events-none absolute top-0 right-6 flex items-start gap-3 opacity-90">
            <BlossomSvg size={22} color="#FDE047" className="mt-3" />
            <LanternSvg size={28} />
            <LanternSvg size={22} className="hidden sm:block" />
          </div>
          <div className="pointer-events-none absolute -bottom-3 left-4 flex items-center gap-2 opacity-75">
            <BlossomSvg size={26} color="#FDE047" />
            <BlossomSvg size={18} color="#FBCFE8" />
            <BlossomSvg size={22} color="#FBBF24" />
          </div>
        </>
      ) : (
        <div className="pointer-events-none absolute top-3 right-6 text-4xl sm:text-5xl opacity-25 select-none">
          {event.emojiLeft} {event.emojiRight}
        </div>
      )}

      <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4 pr-0 md:pr-28">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/30 text-amber-100 text-xs font-semibold tracking-wide mb-2">
            <span>{event.emojiLeft}</span>
            <span>{event.badge.replace(/^[^\s]+\s/, "")}</span>
            <span>{event.emojiRight}</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-bold text-white m-0">
            {event.title}
          </h3>
          <p className="text-white/90 text-sm mt-1 mb-0">
            {event.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isSuggestedActive ? (
            <button
              type="button"
              onClick={() => onApplyTetPreset?.(event.suggestedPreset)}
              className="cursor-pointer px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm shadow-sm transition-colors border-0"
            >
              {event.suggestedPresetLabel}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/20 border border-white/35 text-white text-xs font-semibold">
              ✨ Đang dùng bộ màu gợi ý dịp này
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

const FALLING_BLOSSOMS = [
  { id: 1, left: "4%", size: 18, duration: "11s", delay: "-2s", sway: 28, type: "mai" },
  { id: 2, left: "10%", size: 15, duration: "14s", delay: "-7s", sway: -24, type: "dao" },
  { id: 3, left: "16%", size: 21, duration: "10s", delay: "-4s", sway: 32, type: "mai" },
  { id: 4, left: "22%", size: 16, duration: "15s", delay: "-9s", sway: -26, type: "dao" },
  { id: 5, left: "28%", size: 19, duration: "12s", delay: "-1s", sway: 22, type: "dao" },
  { id: 6, left: "34%", size: 14, duration: "13s", delay: "-6s", sway: -30, type: "mai" },
  { id: 7, left: "40%", size: 22, duration: "11.5s", delay: "-10s", sway: 26, type: "mai" },
  { id: 8, left: "46%", size: 16, duration: "14.5s", delay: "-3s", sway: -22, type: "dao" },
  { id: 9, left: "52%", size: 18, duration: "10.5s", delay: "-8s", sway: 30, type: "dao" },
  { id: 10, left: "58%", size: 15, duration: "13.5s", delay: "-5s", sway: -28, type: "mai" },
  { id: 11, left: "64%", size: 20, duration: "12s", delay: "-11s", sway: 24, type: "mai" },
  { id: 12, left: "70%", size: 16, duration: "15.5s", delay: "-2.5s", sway: -26, type: "dao" },
  { id: 13, left: "76%", size: 19, duration: "11s", delay: "-6.5s", sway: 32, type: "dao" },
  { id: 14, left: "82%", size: 14, duration: "14s", delay: "-9.5s", sway: -20, type: "mai" },
  { id: 15, left: "88%", size: 21, duration: "10.5s", delay: "-1.5s", sway: 26, type: "mai" },
  { id: 16, left: "93%", size: 17, duration: "13s", delay: "-4.5s", sway: -24, type: "dao" },
  { id: 17, left: "13%", size: 14, duration: "16s", delay: "-12s", sway: 20, type: "dao" },
  { id: 18, left: "79%", size: 15, duration: "14.5s", delay: "-7.5s", sway: -22, type: "mai" },
];

const FIREWORK_COLORS = ["#FDE047", "#F59E0B", "#F43F5E", "#38BDF8", "#C084FC", "#34D399"];

const NewYearFireworks = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === "undefined") return undefined;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return undefined;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let animId = null;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", handleResize);

    const rockets = [];
    const particles = [];
    let lastSpawn = 0;

    const spawnRocket = () => {
      rockets.push({
        x: width * (0.12 + Math.random() * 0.76),
        y: height + 10,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -(7.5 + Math.random() * 3.5),
        targetY: height * (0.16 + Math.random() * 0.36),
        color: FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)],
        trail: [],
      });
    };

    const burst = (rocket) => {
      const count = 32;
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.15;
        const speed = 1.8 + Math.random() * 3.8;
        particles.push({
          x: rocket.x,
          y: rocket.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.014 + Math.random() * 0.012,
          radius: 1.6 + Math.random() * 1.6,
          color: Math.random() > 0.3 ? rocket.color : FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)],
        });
      }
    };

    const render = (now) => {
      ctx.clearRect(0, 0, width, height);

      if (now - lastSpawn > 850 && rockets.length < 3) {
        spawnRocket();
        lastSpawn = now;
      }

      for (let i = rockets.length - 1; i >= 0; i -= 1) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 8) r.trail.shift();

        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.045;

        // Vẽ vệt pháo hoa bắn lên từ dưới
        for (let t = 0; t < r.trail.length; t += 1) {
          const pt = r.trail[t];
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
          ctx.fillStyle = r.color;
          ctx.globalAlpha = (t + 1) / r.trail.length * 0.65;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = "#FEF08A";
        ctx.globalAlpha = 1;
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.8) {
          burst(r);
          rockets.splice(i, 1);
        }
      }

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.98;
        p.vy = p.vy * 0.98 + 0.055;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = p.alpha;
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);

    return () => {
      if (animId) window.cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-[999] print:hidden"
      aria-hidden="true"
    />
  );
};

export const TetFallingBlossoms = ({ presetKeyOverride }) => {
  const { theme } = useTheme();
  const effectsEnabled = useSeasonalEffectsEnabled();
  const activeKey = presetKeyOverride || theme?.preset;
  const decoType = getThemeDecorationType(activeKey);
  if (!effectsEnabled || !decoType || !isFestiveThemePreset(activeKey)) return null;

  if (decoType === "new_year") {
    return <NewYearFireworks />;
  }

  const renderParticle = (item) => {
    if (decoType === "christmas") {
      return <SnowflakeSvg size={item.size} />;
    }
    if (decoType === "national") {
      const mod = item.id % 3;
      if (mod === 0) return <FivePointStarSvg size={item.size} />;
      if (mod === 1) return <VietnamFlagSvg size={Math.round(item.size * 1.35)} />;
      return <PartyFlagSvg size={Math.round(item.size * 1.35)} />;
    }
    if (decoType === "new_year" || decoType === "teachers") {
      return (
        <StarSparkleSvg
          size={item.size}
          color={item.type === "mai" ? "#FDE047" : "#FBBF24"}
        />
      );
    }
    if (decoType === "floral") {
      return (
        <BlossomSvg
          size={item.size}
          color={item.type === "mai" ? "#FBCFE8" : "#F472B6"}
        />
      );
    }
    return (
      <BlossomSvg
        size={item.size}
        color={item.type === "mai" ? "#FACC15" : "#F9A8D4"}
      />
    );
  };

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[999] overflow-hidden select-none print:hidden tet-blossom-layer"
      aria-hidden="true"
    >
      <style>{`
        @keyframes tetBlossomFall {
          0% {
            transform: translate3d(0, -40px, 0) rotate(0deg);
            opacity: 0;
          }
          8% {
            opacity: 0.92;
          }
          50% {
            transform: translate3d(var(--sway-x, 24px), 50vh, 0) rotate(180deg);
            opacity: 0.88;
          }
          92% {
            opacity: 0.85;
          }
          100% {
            transform: translate3d(calc(var(--sway-x, 24px) * -0.5), 105vh, 0) rotate(360deg);
            opacity: 0;
          }
        }
        .tet-blossom-item {
          position: absolute;
          top: -36px;
          will-change: transform, opacity;
          animation-name: tetBlossomFall;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
          filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.14));
        }
        @media (prefers-reduced-motion: reduce) {
          .tet-blossom-layer {
            display: none;
          }
        }
      `}</style>
      {FALLING_BLOSSOMS.map((item) => (
        <div
          key={item.id}
          className="tet-blossom-item"
          style={{
            left: item.left,
            animationDuration: item.duration,
            animationDelay: item.delay,
            "--sway-x": `${item.sway}px`,
          }}
        >
          {renderParticle(item)}
        </div>
      ))}
    </div>
  );
};

TetFallingBlossoms.propTypes = {
  presetKeyOverride: PropTypes.string,
};

TetMembersBanner.propTypes = {
  currentPreset: PropTypes.string,
  onApplyTetPreset: PropTypes.func,
};
