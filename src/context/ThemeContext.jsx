import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import Cookies from "js-cookie";
import { jwtDecode } from "jwt-decode";
import { getUserInfo } from "../api/auth";

export const THEME_PRESETS = [
  {
    key: "blue_ocean",
    name: "Xanh đại dương",
    desc: "Chuẩn mực, trang nhã, hiện đại (Mặc định)",
    headerBg: "linear-gradient(90deg, #0a2540 0%, #0d3868 50%, #154c8a 100%)",
    sidebarBg: "linear-gradient(180deg, #0a2540 0%, #0f335a 50%, #154275 100%)",
    popupBg: "linear-gradient(180deg, #0a2540 0%, #10335e 50%, #154275 100%)",
    previewColors: ["#0a2540", "#0d3868", "#154c8a"],
  },
  {
    key: "emerald_green",
    name: "Xanh lục bảo",
    desc: "Tươi mới, năng động, thư thái",
    headerBg: "linear-gradient(90deg, #064e3b 0%, #065f46 50%, #047857 100%)",
    sidebarBg: "linear-gradient(180deg, #064e3b 0%, #065f46 50%, #0f766e 100%)",
    popupBg: "linear-gradient(180deg, #064e3b 0%, #065f46 50%, #0f766e 100%)",
    previewColors: ["#064e3b", "#065f46", "#047857"],
  },
  {
    key: "royal_purple",
    name: "Tím than quý phái",
    desc: "Sang trọng, uy quyền, tinh tế",
    headerBg: "linear-gradient(90deg, #2e1065 0%, #3b0764 50%, #581c87 100%)",
    sidebarBg: "linear-gradient(180deg, #2e1065 0%, #3b0764 50%, #4c1d95 100%)",
    popupBg: "linear-gradient(180deg, #2e1065 0%, #3b0764 50%, #4c1d95 100%)",
    previewColors: ["#2e1065", "#3b0764", "#581c87"],
  },
  {
    key: "burgundy_wine",
    name: "Đỏ rượu vang",
    desc: "Ấm cúng, lịch lãm, nổi bật",
    headerBg: "linear-gradient(90deg, #4c0519 0%, #701a28 50%, #881337 100%)",
    sidebarBg: "linear-gradient(180deg, #4c0519 0%, #701a28 50%, #9f1239 100%)",
    popupBg: "linear-gradient(180deg, #4c0519 0%, #701a28 50%, #9f1239 100%)",
    previewColors: ["#4c0519", "#701a28", "#881337"],
  },
  {
    key: "midnight_slate",
    name: "Xám than chì",
    desc: "Tối giản, mạnh mẽ, công nghệ",
    headerBg: "linear-gradient(90deg, #0f172a 0%, #1e293b 50%, #334155 100%)",
    sidebarBg: "linear-gradient(180deg, #0f172a 0%, #1e293b 50%, #334155 100%)",
    popupBg: "linear-gradient(180deg, #0f172a 0%, #1e293b 50%, #334155 100%)",
    previewColors: ["#0f172a", "#1e293b", "#334155"],
  },
  {
    key: "sunset_amber",
    name: "Cam hổ phách",
    desc: "Nhiệt huyết, ấm áp, sinh động",
    headerBg: "linear-gradient(90deg, #7c2d12 0%, #9a3412 50%, #c2410c 100%)",
    sidebarBg: "linear-gradient(180deg, #7c2d12 0%, #9a3412 50%, #c2410c 100%)",
    popupBg: "linear-gradient(180deg, #7c2d12 0%, #9a3412 50%, #c2410c 100%)",
    previewColors: ["#7c2d12", "#9a3412", "#c2410c"],
  },
  {
    key: "teal_ocean",
    name: "Xanh mòng két",
    desc: "Cân bằng, thanh thoát, hài hòa",
    headerBg: "linear-gradient(90deg, #134e4a 0%, #115e59 50%, #0f766e 100%)",
    sidebarBg: "linear-gradient(180deg, #134e4a 0%, #115e59 50%, #0d9488 100%)",
    popupBg: "linear-gradient(180deg, #134e4a 0%, #115e59 50%, #0d9488 100%)",
    previewColors: ["#134e4a", "#115e59", "#0f766e"],
  },
  {
    key: "deep_black",
    name: "Đen tuyền huyền bí",
    desc: "Cổ điển, chuyên nghiệp, tập trung",
    headerBg: "linear-gradient(90deg, #18181b 0%, #27272a 50%, #3f3f46 100%)",
    sidebarBg: "linear-gradient(180deg, #18181b 0%, #27272a 50%, #3f3f46 100%)",
    popupBg: "linear-gradient(180deg, #18181b 0%, #27272a 50%, #3f3f46 100%)",
    previewColors: ["#18181b", "#27272a", "#3f3f46"],
  },
  {
    key: "tet_crimson_gold",
    name: "Tết Đỏ Lộc Xuân",
    desc: "Đỏ thắm & vàng kim, lồng đèn & hoa mai rực rỡ",
    headerBg: "linear-gradient(90deg, #7f1d1d 0%, #b91c1c 45%, #dc2626 80%, #b45309 100%)",
    sidebarBg: "linear-gradient(180deg, #7f1d1d 0%, #991b1b 50%, #b91c1c 100%)",
    popupBg: "linear-gradient(180deg, #7f1d1d 0%, #991b1b 50%, #b91c1c 100%)",
    previewColors: ["#7f1d1d", "#dc2626", "#f59e0b"],
    isTet: true,
  },
  {
    key: "tet_golden_apricot",
    name: "Tết Mai Vàng Phú Quý",
    desc: "Sắc vàng mai ấm áp hòa quyện đỏ may mắn",
    headerBg: "linear-gradient(90deg, #78350f 0%, #b45309 45%, #d97706 85%, #991b1b 100%)",
    sidebarBg: "linear-gradient(180deg, #78350f 0%, #92400e 50%, #b45309 100%)",
    popupBg: "linear-gradient(180deg, #78350f 0%, #92400e 50%, #b45309 100%)",
    previewColors: ["#78350f", "#d97706", "#fbbf24"],
    isTet: true,
  },
  {
    key: "tet_peach_blossom",
    name: "Tết Đào Phai Rực Rỡ",
    desc: "Hồng đào xuân tươi tắn & đỏ son truyền thống",
    headerBg: "linear-gradient(90deg, #831843 0%, #be185d 45%, #db2777 80%, #b91c1c 100%)",
    sidebarBg: "linear-gradient(180deg, #831843 0%, #9d174d 50%, #be185d 100%)",
    popupBg: "linear-gradient(180deg, #831843 0%, #9d174d 50%, #be185d 100%)",
    previewColors: ["#831843", "#db2777", "#fbbf24"],
    isTet: true,
  },
  {
    key: "holiday_christmas",
    name: "Giáng Sinh An Lành",
    desc: "Xanh thông Noel kết hợp đỏ ấm áp & tuyết rơi",
    headerBg: "linear-gradient(90deg, #064e3b 0%, #047857 45%, #b91c1c 85%, #991b1b 100%)",
    sidebarBg: "linear-gradient(180deg, #064e3b 0%, #065f46 50%, #7f1d1d 100%)",
    popupBg: "linear-gradient(180deg, #064e3b 0%, #065f46 50%, #7f1d1d 100%)",
    previewColors: ["#064e3b", "#047857", "#dc2626"],
    isHoliday: true,
  },
  {
    key: "holiday_new_year",
    name: "Chào Năm Mới (Tết Tây)",
    desc: "Xanh đêm giao thừa & ánh vàng pháo hoa rực rỡ",
    headerBg: "linear-gradient(90deg, #1e1b4b 0%, #312e81 45%, #4f46e5 78%, #b45309 100%)",
    sidebarBg: "linear-gradient(180deg, #1e1b4b 0%, #312e81 55%, #3730a3 100%)",
    popupBg: "linear-gradient(180deg, #1e1b4b 0%, #312e81 55%, #3730a3 100%)",
    previewColors: ["#1e1b4b", "#4f46e5", "#f59e0b"],
    isHoliday: true,
  },
  {
    key: "holiday_womens_day",
    name: "Sắc Hồng 08/3 & 20/10",
    desc: "Tôn vinh phái đẹp với sắc hồng đào & cánh hoa rơi",
    headerBg: "linear-gradient(90deg, #831843 0%, #be185d 45%, #db2777 80%, #f43f5e 100%)",
    sidebarBg: "linear-gradient(180deg, #831843 0%, #9d174d 55%, #be185d 100%)",
    popupBg: "linear-gradient(180deg, #831843 0%, #9d174d 55%, #be185d 100%)",
    previewColors: ["#831843", "#db2777", "#fb7185"],
    isHoliday: true,
  },
  {
    key: "holiday_national_day",
    name: "Đỏ Sao Vàng (30/4 - 02/9)",
    desc: "Sắc đỏ cờ Tổ quốc & sao vàng tự hào dân tộc",
    headerBg: "linear-gradient(90deg, #7f1d1d 0%, #b91c1c 55%, #dc2626 82%, #b45309 100%)",
    sidebarBg: "linear-gradient(180deg, #7f1d1d 0%, #991b1b 55%, #b91c1c 100%)",
    popupBg: "linear-gradient(180deg, #7f1d1d 0%, #991b1b 55%, #b91c1c 100%)",
    previewColors: ["#7f1d1d", "#dc2626", "#facc15"],
    isHoliday: true,
  },
  {
    key: "holiday_teachers_day",
    name: "Tri Ân Thầy Cô (20/11)",
    desc: "Xanh học thuật trang trọng & ánh vàng tri ân",
    headerBg: "linear-gradient(90deg, #1e3a8a 0%, #1d4ed8 55%, #b45309 92%)",
    sidebarBg: "linear-gradient(180deg, #172554 0%, #1e3a8a 55%, #1d4ed8 100%)",
    popupBg: "linear-gradient(180deg, #172554 0%, #1e3a8a 55%, #1d4ed8 100%)",
    previewColors: ["#1e3a8a", "#1d4ed8", "#f59e0b"],
    isHoliday: true,
  },
  {
    key: "custom",
    name: "Tự chọn màu sắc",
    desc: "Tùy biến tự do màu Header & Sidebar",
    headerBg: "#0f172a",
    sidebarBg: "#1e293b",
    popupBg: "#1e293b",
    previewColors: ["#0f172a", "#1e293b", "#334155"],
  },
];

export const DEFAULT_THEME = {
  preset: "blue_ocean",
  headerBg: "linear-gradient(90deg, #0a2540 0%, #0d3868 50%, #154c8a 100%)",
  sidebarBg: "linear-gradient(180deg, #0a2540 0%, #0f335a 50%, #154275 100%)",
  popupBg: "linear-gradient(180deg, #0a2540 0%, #10335e 50%, #154275 100%)",
};

const getCurrentUserIdFromToken = () => {
  try {
    const token = Cookies.get("accessToken");
    if (!token) return null;
    const decoded = jwtDecode(token);
    return decoded?.userId || decoded?.id || decoded?.sub || null;
  } catch {
    return null;
  }
};

const getThemeStorageKey = (userId = null) => {
  const uid = userId || getCurrentUserIdFromToken();
  return uid ? `user_theme_preference_${uid}` : "user_theme_preference";
};

const ThemeContext = createContext({
  theme: DEFAULT_THEME,
  setThemeState: () => {},
  applyPreset: () => {},
  applyCustomTheme: () => {},
  resetToDefault: () => {},
  syncThemeFromUser: async () => {},
  presets: THEME_PRESETS,
});

export const useTheme = () => useContext(ThemeContext);

// Áp dụng CSS Custom Properties trực tiếp lên document.documentElement
const applyCssVariables = (theme) => {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const headerBg = theme.headerBg || DEFAULT_THEME.headerBg;
  const sidebarBg = theme.sidebarBg || DEFAULT_THEME.sidebarBg;
  const popupBg = theme.popupBg || sidebarBg;

  root.style.setProperty("--app-header-bg", headerBg);
  root.style.setProperty("--app-sidebar-bg", sidebarBg);
  root.style.setProperty("--app-sidebar-popup-bg", popupBg);
};

export const ThemeProvider = ({ children }) => {
  const [theme, setTheme] = useState(() => {
    try {
      const storageKey = getThemeStorageKey();
      const saved = localStorage.getItem(storageKey) || localStorage.getItem("user_theme_preference");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && (parsed.headerBg || parsed.preset)) {
          applyCssVariables(parsed);
          return {
            preset: parsed.preset || "blue_ocean",
            headerBg: parsed.headerBg || DEFAULT_THEME.headerBg,
            sidebarBg: parsed.sidebarBg || DEFAULT_THEME.sidebarBg,
            popupBg: parsed.popupBg || parsed.sidebarBg || DEFAULT_THEME.popupBg,
          };
        }
      }
    } catch (e) {
      console.error("Lỗi đọc theme từ localStorage:", e);
    }
    applyCssVariables(DEFAULT_THEME);
    return DEFAULT_THEME;
  });

  // Cập nhật CSS variables khi theme thay đổi
  useEffect(() => {
    applyCssVariables(theme);
    try {
      localStorage.setItem(getThemeStorageKey(), JSON.stringify(theme));
    } catch (e) {
      console.error("Lỗi lưu theme vào localStorage:", e);
    }
  }, [theme]);

  // Đồng bộ theme từ thông tin User API khi đăng nhập / có token
  const syncThemeFromUser = useCallback(async () => {
    const userId = getCurrentUserIdFromToken();
    if (!userId) return;
    try {
      const res = await getUserInfo(userId);
      const userObj = res?.user || res?.data;
      const userTheme = userObj?.themePreference;
      if (userTheme && (userTheme.preset || userTheme.headerBg)) {
        let resolvedHeader = userTheme.headerBg;
        let resolvedSidebar = userTheme.sidebarBg;
        let resolvedPopup = userTheme.sidebarBg;

        if (userTheme.preset && userTheme.preset !== "custom") {
          const matched = THEME_PRESETS.find((p) => p.key === userTheme.preset);
          if (matched) {
            resolvedHeader = matched.headerBg;
            resolvedSidebar = matched.sidebarBg;
            resolvedPopup = matched.popupBg;
          }
        }

        const nextTheme = {
          preset: userTheme.preset || "blue_ocean",
          headerBg: resolvedHeader || DEFAULT_THEME.headerBg,
          sidebarBg: resolvedSidebar || DEFAULT_THEME.sidebarBg,
          popupBg: resolvedPopup || DEFAULT_THEME.popupBg,
        };

        try {
          localStorage.setItem(getThemeStorageKey(userId), JSON.stringify(nextTheme));
        } catch {
          // ignore storage quota errors
        }

        setTheme((prev) => {
          if (
            prev.preset === nextTheme.preset &&
            prev.headerBg === nextTheme.headerBg &&
            prev.sidebarBg === nextTheme.sidebarBg
          ) {
            return prev;
          }
          return nextTheme;
        });
      }
    } catch (err) {
      console.error("Lỗi đồng bộ theme từ API:", err);
    }
  }, []);

  useEffect(() => {
    syncThemeFromUser();
  }, [syncThemeFromUser]);

  const applyPreset = useCallback((presetKey) => {
    const found = THEME_PRESETS.find((p) => p.key === presetKey);
    if (!found) return;
    setTheme({
      preset: found.key,
      headerBg: found.headerBg,
      sidebarBg: found.sidebarBg,
      popupBg: found.popupBg || found.sidebarBg,
    });
  }, []);

  const applyCustomTheme = useCallback((headerBg, sidebarBg) => {
    setTheme({
      preset: "custom",
      headerBg: headerBg || DEFAULT_THEME.headerBg,
      sidebarBg: sidebarBg || DEFAULT_THEME.sidebarBg,
      popupBg: sidebarBg || DEFAULT_THEME.sidebarBg,
    });
  }, []);

  const resetToDefault = useCallback(() => {
    setTheme(DEFAULT_THEME);
  }, []);

  const setThemeState = useCallback((newTheme) => {
    setTheme((prev) => ({
      ...prev,
      ...newTheme,
    }));
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setThemeState,
        applyPreset,
        applyCustomTheme,
        resetToDefault,
        syncThemeFromUser,
        presets: THEME_PRESETS,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export default ThemeContext;
