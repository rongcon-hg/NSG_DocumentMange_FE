import { Layout } from "antd";
import PropTypes from "prop-types";
import { useSystemConfig } from "../../context/SystemConfigContext";
import { TetHeaderOverlay } from "../../components/TetDecorations.jsx";
import SeasonalMusicToggle from "../../components/SeasonalMusicToggle.jsx";
import { isFestiveThemePreset } from "../../utils/seasonalEvents.js";

const { Header } = Layout;

const AppHeader = ({ themeHeaderBg, presetKey }) => {
  const { config, getLogoUrl } = useSystemConfig();
  const hasThemedHeader = Boolean(themeHeaderBg && presetKey && presetKey !== "blue_ocean");

  return (
    <Header
      className="fixed w-full top-0 p-2 z-50 left-0 flex items-center justify-between shadow-md px-3 sm:px-6 h-14 sm:h-16 overflow-hidden transition-all duration-300"
      style={
        hasThemedHeader
          ? { background: themeHeaderBg, color: "#fff" }
          : { background: "#ffffff" }
      }
    >
      {isFestiveThemePreset(presetKey) && <TetHeaderOverlay presetKey={presetKey} />}
      <div className="flex items-center min-w-0 max-w-full relative z-10">
        <img
          src={getLogoUrl()}
          alt="Company Logo"
          className="w-8 h-8 sm:w-10 sm:h-10 mr-2 sm:mr-3 object-contain flex-shrink-0 rounded"
        />
        <h1
          className={`text-sm sm:text-lg md:text-xl font-bold uppercase truncate ${
            hasThemedHeader ? "text-white" : "text-gray-800"
          }`}
        >
          {config?.organizationName || "Trường Cao Đẳng Bách Khoa Nam Sài Gòn"}
        </h1>
      </div>
      <div className="relative z-10 flex-shrink-0 ml-2">
        <SeasonalMusicToggle
          presetOverride={presetKey}
          compact
          lightMode={!hasThemedHeader}
        />
      </div>
    </Header>
  );
};

AppHeader.propTypes = {
  themeHeaderBg: PropTypes.string,
  presetKey: PropTypes.string,
};

export default AppHeader;
