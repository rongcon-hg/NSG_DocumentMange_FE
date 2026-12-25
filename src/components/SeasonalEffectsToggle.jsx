import { useEffect, useState } from "react";
import { Switch, Tooltip } from "antd";

const EFFECTS_PREF_KEY = "seasonal_effects_enabled";

const SeasonalEffectsToggle = () => {
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(EFFECTS_PREF_KEY) !== "false";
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

  const handleChange = (checked) => {
    setEnabled(checked);
    try {
      localStorage.setItem(EFFECTS_PREF_KEY, String(checked));
    } catch {
      // ignore storage error
    }
    window.dispatchEvent(new CustomEvent("seasonal-effects-sync", { detail: checked }));
  };

  return (
    <Tooltip title="Bật hoặc tắt hiệu ứng rơi (hoa đào, hoa mai, tuyết, sao...) và trang trí lễ hội">
      <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
        <span className="font-medium">✨ Hiệu ứng</span>
        <Switch
          size="small"
          checked={enabled}
          onChange={handleChange}
          checkedChildren="Bật"
          unCheckedChildren="Tắt"
        />
      </div>
    </Tooltip>
  );
};

export default SeasonalEffectsToggle;
