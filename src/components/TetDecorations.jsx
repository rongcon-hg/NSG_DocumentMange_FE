import PropTypes from "prop-types";

export const TET_PRESET_KEYS = [
  "tet_crimson_gold",
  "tet_golden_apricot",
  "tet_peach_blossom",
];

export const isTetThemePreset = (presetKey) =>
  TET_PRESET_KEYS.includes(String(presetKey || ""));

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

export const TetHeaderOverlay = () => (
  <div
    className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
    aria-hidden="true"
  >
    <div
      className="absolute bottom-0 left-0 right-0 h-[2px]"
      style={{ background: "linear-gradient(90deg, transparent, #fbbf24, #fde68a, #fbbf24, transparent)" }}
    />
    <div className="hidden md:flex items-start gap-2 absolute top-0 left-[26%] opacity-90">
      <LanternSvg size={22} />
      <BlossomSvg size={18} color="#FDE047" className="mt-2" />
    </div>
    <div className="hidden lg:flex items-start gap-2 absolute top-0 right-[24%] opacity-90">
      <BlossomSvg size={16} color="#FBCFE8" className="mt-3" />
      <LanternSvg size={22} />
    </div>
    <BlossomSvg size={14} color="#FDE047" className="hidden sm:block absolute top-2 left-[48%] opacity-70" />
    <BlossomSvg size={14} color="#FDE047" className="hidden sm:block absolute bottom-2 right-[38%] opacity-70" />
  </div>
);

export const TetSidebarOverlay = () => (
  <div
    className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
    aria-hidden="true"
  >
    <div className="absolute top-12 right-2 opacity-60">
      <LanternSvg size={20} />
    </div>
    <div className="absolute bottom-24 left-3 opacity-45">
      <BlossomSvg size={26} color="#FDE047" />
    </div>
    <div className="absolute bottom-14 right-4 opacity-40">
      <BlossomSvg size={20} color="#FBCFE8" />
    </div>
  </div>
);

export const TetMembersBanner = ({ currentPreset, onApplyTetPreset }) => {
  const isTetActive = isTetThemePreset(currentPreset);

  return (
    <div
      className="relative overflow-hidden rounded-2xl mb-6 p-5 sm:p-6 text-white shadow-md border border-amber-300/60"
      style={{
        background:
          "linear-gradient(120deg, #7f1d1d 0%, #b91c1c 45%, #dc2626 75%, #b45309 100%)",
      }}
    >
      {/* Decorative lanterns & blossoms */}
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

      <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4 pr-0 md:pr-28">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/50 text-amber-200 text-xs font-semibold tracking-wide mb-2">
            <span>🏮</span>
            <span>KHÔNG KHÍ TẾT CỔ TRUYỀN VIỆT NAM</span>
            <span>🌼</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-bold text-amber-100 m-0">
            Chúc Mừng Năm Mới — An Khang Thịnh Vượng
          </h3>
          <p className="text-amber-50/90 text-sm mt-1 mb-0">
            Kính chúc Quý Thầy/Cô và Cán bộ năm mới nhiều sức khỏe, vạn sự như ý. Bạn có thể chọn bộ màu Tết bên dưới để trang trí Header &amp; Menu làm việc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isTetActive ? (
            <button
              type="button"
              onClick={() => onApplyTetPreset?.("tet_crimson_gold")}
              className="cursor-pointer px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-red-950 font-semibold text-sm shadow-sm transition-colors border-0"
            >
              🏮 Bật giao diện Tết Đỏ Lộc Xuân
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400/25 border border-amber-300/60 text-amber-100 text-xs font-semibold">
              ✨ Đang dùng giao diện Tết Việt Nam
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

TetMembersBanner.propTypes = {
  currentPreset: PropTypes.string,
  onApplyTetPreset: PropTypes.func,
};
