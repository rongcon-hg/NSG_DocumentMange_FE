import { useMemo } from "react";
import Header from "./Header";
import FormLogin from "./Fromlogin";
import { useSystemConfig } from "../../context/SystemConfigContext";
import { useTheme, THEME_PRESETS } from "../../context/ThemeContext";
import { TetFallingBlossoms } from "../../components/TetDecorations";
import { getCurrentSeasonalEvent } from "../../utils/seasonalEvents";

const Login = () => {
    const { getLoginBgUrl, config } = useSystemConfig();
    const { theme } = useTheme();
    const bgUrl = getLoginBgUrl();

    const { effectivePresetKey, effectiveHeaderBg, seasonalEvent } = useMemo(() => {
        const event = getCurrentSeasonalEvent(new Date());
        const savedPreset = theme?.preset;
        const useSeasonalDefault =
            (!savedPreset || savedPreset === "blue_ocean") && event.key !== "regular";
        const presetKey = useSeasonalDefault ? event.suggestedPreset : (savedPreset || "blue_ocean");
        const matched = THEME_PRESETS.find((p) => p.key === presetKey);
        const headerBg = useSeasonalDefault
            ? (matched?.headerBg || theme?.headerBg)
            : (theme?.headerBg || matched?.headerBg);
        return {
            effectivePresetKey: presetKey,
            effectiveHeaderBg: headerBg,
            seasonalEvent: event,
        };
    }, [theme]);

    const containerStyle = config?.loginBackground
        ? { backgroundImage: `url(${bgUrl})`, backgroundSize: "100% 100%" }
        : seasonalEvent.key !== "regular"
        ? { background: seasonalEvent.gradient }
        : undefined;

    return (
        <>
            <Header themeHeaderBg={effectiveHeaderBg} presetKey={effectivePresetKey} />
            <TetFallingBlossoms presetKeyOverride={effectivePresetKey} />
            <div
                className="login-container relative flex flex-col justify-center items-center max-h-[100vw] w-full bg-gray-100 overflow-hidden"
                style={containerStyle}
            >
                {seasonalEvent.key !== "regular" && (
                    <div
                        className="mb-3 px-4 py-1.5 rounded-full text-white text-xs sm:text-sm font-semibold shadow-md border border-white/30 backdrop-blur-sm z-10 flex items-center gap-2"
                        style={{ background: "rgba(15, 23, 42, 0.55)" }}
                    >
                        <span>{seasonalEvent.emojiLeft}</span>
                        <span>{seasonalEvent.title}</span>
                        <span>{seasonalEvent.emojiRight}</span>
                    </div>
                )}
                <FormLogin />
            </div>
        </>
    );
};

export default Login;
