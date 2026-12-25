import { useEffect, useState } from "react";
import { Button, Tooltip } from "antd";
import { SoundOutlined, MutedOutlined } from "@ant-design/icons";
import PropTypes from "prop-types";
import { useTheme } from "../context/ThemeContext.jsx";
import { seasonalMusicPlayer } from "../utils/seasonalMusic.js";

const MUSIC_PREF_KEY = "seasonal_music_enabled";

const SeasonalMusicToggle = ({ presetOverride, compact = false, lightMode = false }) => {
  const { theme } = useTheme();
  const activePreset = presetOverride || theme?.preset;
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(MUSIC_PREF_KEY) === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onSync = (e) => {
      if (typeof e?.detail === "boolean") {
        setEnabled(e.detail);
      }
    };
    window.addEventListener("seasonal-music-sync", onSync);
    return () => window.removeEventListener("seasonal-music-sync", onSync);
  }, []);

  useEffect(() => {
    if (enabled) {
      seasonalMusicPlayer.updateTheme(activePreset);
    }
  }, [enabled, activePreset]);

  const handleToggle = () => {
    const next = !enabled;
    setEnabled(next);
    try {
      localStorage.setItem(MUSIC_PREF_KEY, String(next));
    } catch {
      // ignore storage error
    }
    window.dispatchEvent(new CustomEvent("seasonal-music-sync", { detail: next }));

    if (next) {
      seasonalMusicPlayer.start(activePreset);
    } else {
      seasonalMusicPlayer.stop();
    }
  };

  const melodyInfo = seasonalMusicPlayer.getMelodyInfo(activePreset);
  const tooltipText = enabled
    ? `Đang phát: ${melodyInfo.label} (Bấm để tắt)`
    : `Bật nhạc nền: ${melodyInfo.label}`;

  return (
    <Tooltip title={tooltipText}>
      <Button
        size={compact ? "small" : "middle"}
        type={enabled ? "primary" : "text"}
        icon={enabled ? <SoundOutlined /> : <MutedOutlined />}
        onClick={handleToggle}
        className={
          lightMode
            ? enabled
              ? "bg-amber-400 hover:bg-amber-300 text-slate-950 border-0 font-medium"
              : "text-gray-700 hover:bg-gray-100"
            : enabled
            ? "bg-amber-400/90 hover:bg-amber-300 text-slate-950 border-0 font-medium"
            : "text-white hover:text-amber-200 hover:bg-white/10 border-0"
        }
      >
        {!compact && (enabled ? "Đang phát nhạc" : "Nhạc chủ đề")}
      </Button>
    </Tooltip>
  );
};

SeasonalMusicToggle.propTypes = {
  presetOverride: PropTypes.string,
  compact: PropTypes.bool,
  lightMode: PropTypes.bool,
};

export default SeasonalMusicToggle;
