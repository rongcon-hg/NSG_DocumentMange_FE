import { useEffect, useState } from "react";
import { Layout, Avatar, Dropdown, Menu, message, Button, Badge, Popover, Tooltip } from "antd";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { UserOutlined,/* LockOutlined,*/ LogoutOutlined, MenuOutlined, BellOutlined, CheckOutlined } from "@ant-design/icons";
import Cookies from "js-cookie";
import PropTypes from "prop-types";
import { useNotificationContext } from "../../context/NotificationContext.jsx";
import { useSystemConfig } from "../../context/SystemConfigContext.jsx";
import { useTheme } from "../../context/ThemeContext.jsx";
import { TetHeaderOverlay } from "../../components/TetDecorations.jsx";
import SeasonalMusicToggle from "../../components/SeasonalMusicToggle.jsx";
import { isFestiveThemePreset } from "../../utils/seasonalEvents.js";
import { getPendingRepliesForRecipient } from "../../api/repliedDocApi.js";
import { getDeadlineStatusCounts } from "../../api/documentApi.js";
import { clearAuthSession } from "../../utils/authUtils.js";
import { updateAppBadge, clearAppBadge } from "../../utils/pushNotification.js";
import dayjs from "dayjs";
import "./bell.css";

const { Header } = Layout;

const AppHeader = ({ onMenuClick }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [userName, setUserName] = useState("");
  const [isMobile, setIsMobile] = useState(false);
  const { 
    unreadDocCount, 
    myPendingReplyCount, 
    userRole, 
    userId, 
    todoTaskCount, 
    inProgressTaskCount, 
    overdueTaskCount,
    avatarUrl, 
    emulationCounts,
    trainingPendingCount,
    trainingReportConfirmCount,
    onlineRecordPendingCount,
    workSchedulePendingCount,
    vehiclePendingCount,
    vehiclePendingDetails,
    userNotifications,
    unreadNotificationCount,
    markNotificationAsRead,
    markAllNotificationsAsRead
  } = useNotificationContext();
  const { config, getLogoUrl } = useSystemConfig();
  const { theme, syncThemeFromUser } = useTheme();
  const [totalPendingReplies, setTotalPendingReplies] = useState(0);
  const [deadlineCounts, setDeadlineCounts] = useState({ soonCount: 0, dueTodayCount: 0, overdueCount: 0 });
  const [showPopover, setShowPopover] = useState(false);

  const isAdmin = userRole === "admin" || userRole === "manager";
  const isGvCv = userRole === "chuyenvien";

  useEffect(() => {
    syncThemeFromUser?.();
  }, [syncThemeFromUser]);

  useEffect(() => {
    const storedUserName = Cookies.get("currentUser");
    if (storedUserName) {
      setUserName(storedUserName);
    }
  }, []);

  // Fetch pending replies
  useEffect(() => {
    let interval;
    const fetchPendingReplies = async () => {
      if (isAdmin && userId) {
        try {
          const count = await getPendingRepliesForRecipient(userId);
          setTotalPendingReplies(count);
        } catch (error) {
          setTotalPendingReplies(0);
        }
      }
    };

    fetchPendingReplies();
    interval = setInterval(fetchPendingReplies, 600000);

    return () => clearInterval(interval);
  }, [userId, isAdmin]);

  // Fetch deadline counts
  useEffect(() => {
    let interval;
    const fetchDeadlineCounts = async () => {
      if (userId) {
        try {
          const counts = await getDeadlineStatusCounts(userId);
          setDeadlineCounts(counts);
        } catch (error) {
          setDeadlineCounts({ soonCount: 0, dueTodayCount: 0, overdueCount: 0 });
        }
      }
    };

    fetchDeadlineCounts();
    interval = setInterval(fetchDeadlineCounts, 600000);

    return () => clearInterval(interval);
  }, [userId]);

  // Show Popover một lần duy nhất khi mới đăng nhập lần đầu tiên trong phiên làm việc
  useEffect(() => {
    if (!userId) return;
    const sessionKey = `has_shown_login_notif_${userId}`;
    const alreadyShown = sessionStorage.getItem(sessionKey);
    if (!alreadyShown) {
      const hasPendingReply = !isGvCv && (isAdmin ? totalPendingReplies > 0 : myPendingReplyCount > 0);
      const hasAnyNotification =
        unreadDocCount > 0 ||
        hasPendingReply ||
        todoTaskCount > 0 ||
        (overdueTaskCount || 0) > 0 ||
        deadlineCounts.soonCount > 0 ||
        deadlineCounts.dueTodayCount > 0 ||
        deadlineCounts.overdueCount > 0 ||
        (emulationCounts?.totalActionableCount || 0) > 0 ||
        (trainingPendingCount || 0) > 0 ||
        (trainingReportConfirmCount || 0) > 0 ||
        (onlineRecordPendingCount || 0) > 0 ||
        (workSchedulePendingCount || 0) > 0 ||
        (vehiclePendingCount || 0) > 0 ||
        (unreadNotificationCount || 0) > 0;

      if (hasAnyNotification) {
        setShowPopover(true);
        sessionStorage.setItem(sessionKey, "true");
        const timer = setTimeout(() => setShowPopover(false), 6000);
        return () => clearTimeout(timer);
      }
    }
  }, [userId, unreadDocCount, totalPendingReplies, myPendingReplyCount, todoTaskCount, overdueTaskCount, deadlineCounts, emulationCounts, trainingPendingCount, trainingReportConfirmCount, onlineRecordPendingCount, workSchedulePendingCount, unreadNotificationCount, isGvCv, isAdmin]);

  // Check if mobile screen
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Online / Offline status detector
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      message.success("Đã kết nối lại Internet!");
    };
    const handleOffline = () => {
      setIsOnline(false);
      message.warning("Mất kết nối Internet - Đang hoạt động ở Chế độ ngoại tuyến (Offline Mode)");
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Hàm đăng xuất
  const handleLogout = (e) => {
    if (e && e.domEvent) {
      e.domEvent.preventDefault();
      e.domEvent.stopPropagation();
    } else if (e && e.stopPropagation) {
      e.stopPropagation();
    }
    try {
      clearAuthSession();
    } catch (err) {
      console.error("Error clearing session:", err);
    }
    // Đảm bảo dọn sạch cookie ngay lập tức
    Cookies.remove("accessToken", { path: "/" });
    Cookies.remove("currentUser", { path: "/" });
    Cookies.remove("accessToken");
    Cookies.remove("currentUser");
    try {
      sessionStorage.clear();
      localStorage.clear();
      clearAppBadge();
    } catch (e) {
      // ignore
    }
    window.location.href = "/login";
  };

  // Tính tổng số lượng thông báo
  const pendingReplyBadgeCount = !isGvCv ? (isAdmin ? (totalPendingReplies || 0) : (myPendingReplyCount || 0)) : 0;
  const totalNotifications = (unreadDocCount || 0) + 
                             pendingReplyBadgeCount + 
                             (todoTaskCount || 0) + 
                             (emulationCounts?.totalActionableCount || 0) + 
                             (trainingPendingCount || 0) + 
                             (trainingReportConfirmCount || 0) + 
                             (onlineRecordPendingCount || 0) + 
                             (workSchedulePendingCount || 0) +
                             (unreadNotificationCount || 0);

  // Đồng bộ số thông báo lên App Badge (biểu tượng ứng dụng trên màn hình chính di động/desktop)
  // và hiển thị số thông báo trên tiêu đề tab trình duyệt (ví dụ: (3) Tên đơn vị)
  useEffect(() => {
    updateAppBadge(totalNotifications);

    // Cập nhật số thông báo trên tiêu đề tab trình duyệt
    const baseSiteName = config?.siteName || "Hệ thống Văn phòng số - NSG";
    if (totalNotifications > 0) {
      document.title = `(${totalNotifications > 99 ? "99+" : totalNotifications}) ${baseSiteName}`;
    } else {
      document.title = baseSiteName;
    }
  }, [totalNotifications, config?.siteName]);

  const handleMenuClick = (info) => {
    const key = info?.key;
    if (key === "profile") {
      navigate("/members");
    } else if (key === "logout") {
      handleLogout(info);
    }
  };

  const menuItems = [
    {
      key: "profile",
      icon: <UserOutlined />,
      label: <span className="block w-full">Hồ sơ</span>,
      onClick: () => navigate("/members"),
    },
    {
      key: "logout",
      icon: <LogoutOutlined />,
      danger: true,
      label: (
        <span 
          className="block w-full"
          onClick={(e) => {
            e.stopPropagation();
            handleLogout(e);
          }}
        >
          Đăng xuất
        </span>
      ),
      onClick: (info) => handleLogout(info),
    },
  ];

  // Không hiển thị AppHeader khi ở trong phòng họp số (/meetings/:id) để tránh che giao diện cuộc họp và tối ưu cho khách
  if (location.pathname.startsWith("/meetings/")) {
    return null;
  }

  return (
    <Header
      className="app-header-gradient relative overflow-hidden"
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: isMobile ? "0 15px" : "0 25px",
        color: "#fff",
        height: isMobile ? "70px" : "80px",
        minHeight: isMobile ? "70px" : "80px",
        background: theme?.headerBg || "var(--app-header-bg, linear-gradient(90deg, #0a2540 0%, #0d3868 50%, #154c8a 100%))",
      }}
    >
      {isFestiveThemePreset(theme?.preset) && <TetHeaderOverlay presetKey={theme?.preset} />}
      {/* Left side - Menu button and Logo */}
      <div className="flex items-center space-x-3">
        {/* Mobile menu button */}
        {isMobile && (
          <Button
            type="text"
            icon={<MenuOutlined />}
            onClick={onMenuClick}
            style={{ color: "#fff", border: "none" }}
            className="hover:bg-white/10"
          />
        )}
        
        {/* Logo */}
        <div className="text-white text-lg font-bold min-w-0">
          <Link to="/" className="hover:text-gray-300 transition duration-300 cursor-pointer flex items-center space-x-2 sm:space-x-3 min-w-0">
            <img src={getLogoUrl()} alt="Company Logo" className="w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12 object-contain flex-shrink-0" />
            <span className="hidden sm:inline-block font-bold uppercase text-xs sm:text-sm md:text-base lg:text-lg xl:text-xl truncate max-w-[200px] sm:max-w-[320px] md:max-w-[460px] lg:max-w-[620px]">
              {config?.siteName || 'HỆ THỐNG QUẢN LÝ VĂN BẢN VÀ ĐIỀU HÀNH'}
            </span>
            <span className="sm:hidden font-bold uppercase text-sm truncate max-w-[150px]">
              {config?.shortName || 'QLVB'}
            </span>
          </Link>
        </div>
      </div>

      {/* Right side - Music toggle, Bell notification and User info */}
      <div className="flex items-center gap-2 sm:gap-4 relative z-10">
        <SeasonalMusicToggle compact />
        {/* Bell notification */}
          <Popover

            content={
              <div className="text-sm space-y-2 max-w-sm">
                {unreadDocCount > 0 && (
                  <p>
                    <Link 
                      to="/documents/ReceivedDocumentList" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Bạn có tổng <b>{unreadDocCount}</b> văn bản đến chưa xem.
                    </Link>
                  </p>
                )}
                {deadlineCounts.soonCount > 0 && (
                  <p>
                    <Link 
                      to="/documents/ReceivedDocumentList" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Có <b>{deadlineCounts.soonCount}</b> văn bản sắp đến hạn xử lý.
                    </Link>
                  </p>
                )}
                {deadlineCounts.dueTodayCount > 0 && (
                  <p>
                    <Link 
                      to="/documents/ReceivedDocumentList" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Có <b>{deadlineCounts.dueTodayCount}</b> văn bản đến hạn xử lý.
                    </Link>
                  </p>
                )}
                {deadlineCounts.overdueCount > 0 && (
                  <p>
                    <Link 
                      to="/documents/ReceivedDocumentList" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Có <b>{deadlineCounts.overdueCount}</b> văn bản quá hạn xử lý.
                    </Link>
                  </p>
                )}
                {!isGvCv && (isAdmin ? totalPendingReplies : myPendingReplyCount) > 0 && (
                  <p>
                    <Link 
                      to="/getAllRepliedDoc" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Bạn có <b>{isAdmin ? totalPendingReplies : myPendingReplyCount}</b> văn bản trình ký cần xử lý.
                    </Link>
                  </p>
                )}
                {todoTaskCount > 0 && (
                  <p>
                    <Link 
                      to="/schedule/todo" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Bạn có <b>{todoTaskCount}</b> công việc chưa làm.
                    </Link>
                  </p>
                )}
                {inProgressTaskCount > 0 && (
                  <p>
                    <Link 
                      to="/schedule/inprogress" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Bạn có <b>{inProgressTaskCount}</b> công việc đang làm.
                    </Link>
                  </p>
                )}
                {overdueTaskCount > 0 && (
                  <p>
                    <Link 
                      to="/schedule/overdue" 
                      className="text-red-600 hover:text-red-800 hover:underline font-semibold"
                      onClick={() => setShowPopover(false)}
                    >
                      Có <b>{overdueTaskCount}</b> công việc quá hạn xử lý.
                    </Link>
                  </p>
                )}
                {emulationCounts?.pendingForManager > 0 && (
                  <p>
                    <Link 
                      to="/emulation/list?status=PENDING" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Bạn có <b>{emulationCounts.pendingForManager}</b> hồ sơ đề nghị thi đua chờ xét duyệt.
                    </Link>
                  </p>
                )}
                {emulationCounts?.pendingForBGH > 0 && (
                  <p>
                    <Link 
                      to="/emulation/list?status=SUBMITTED_TO_BGH" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Có <b>{emulationCounts.pendingForBGH}</b> hồ sơ đề nghị thi đua chờ BGH phê duyệt.
                    </Link>
                  </p>
                )}
                {emulationCounts?.rejectedForUser > 0 && (
                  <p>
                    <Link 
                      to="/emulation/list?status=REJECTED" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Bạn có <b>{emulationCounts.rejectedForUser}</b> hồ sơ đề nghị thi đua bị từ chối cần điều chỉnh.
                    </Link>
                  </p>
                )}
                {trainingPendingCount > 0 && (
                  <p>
                    <Link 
                      to="/training/list?status=PENDING" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Bạn có <b>{trainingPendingCount}</b> hồ sơ đăng ký bồi dưỡng chờ xét duyệt.
                    </Link>
                  </p>
                )}
                {trainingReportConfirmCount > 0 && (
                  <p>
                    <Link 
                      to="/training/result-report?status=PENDING_CONFIRM" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Bạn có <b>{trainingReportConfirmCount}</b> hồ sơ báo cáo kết quả bồi dưỡng chờ xác nhận.
                    </Link>
                  </p>
                )}
                {onlineRecordPendingCount > 0 && (
                  <p>
                    <Link 
                      to="/online-records/list?status=PENDING" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Bạn có <b>{onlineRecordPendingCount}</b> hồ sơ trực tuyến chờ xử lý.
                    </Link>
                  </p>
                )}
                {workSchedulePendingCount > 0 && (
                  <p>
                    <Link 
                      to="/work-schedule?tab=pending" 
                      className="text-blue-600 hover:text-blue-800 hover:underline"
                      onClick={() => setShowPopover(false)}
                    >
                      Có <b>{workSchedulePendingCount}</b> lịch công tác chờ Ban Giám Hiệu phê duyệt.
                    </Link>
                  </p>
                )}
                {vehiclePendingCount > 0 && (
                  <p>
                    <Link 
                      to="/vehicles" 
                      className="text-emerald-700 hover:text-emerald-900 hover:underline font-medium"
                      onClick={() => setShowPopover(false)}
                    >
                      🚗 Có <b>{vehiclePendingCount}</b> sự kiện điều xe công tác cần xử lý
                      {vehiclePendingDetails?.bghPendingCount > 0 && ` (${vehiclePendingDetails.bghPendingCount} đơn chờ BGH duyệt)`}
                      {vehiclePendingDetails?.dispatchPendingCount > 0 && ` (${vehiclePendingDetails.dispatchPendingCount} đơn chờ phân bổ)`}
                      {vehiclePendingDetails?.driverTripCount > 0 && ` (${vehiclePendingDetails.driverTripCount} chuyến tài xế phụ trách)`}.
                    </Link>
                  </p>
                )}

                {/* Danh sách thông báo tiến độ việc con (chỉ hiển thị những thông báo chưa đọc) */}
                {userNotifications && userNotifications.filter(n => !n.isRead).length > 0 && (
                  <div className="pt-2 mt-2 border-t border-slate-200">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center justify-between">
                      <span>Thông báo trạng thái</span>
                      <span className="text-emerald-700 bg-emerald-100 text-[10px] px-1.5 py-0.5 rounded font-bold">
                        {userNotifications.filter(n => !n.isRead).length} chưa đọc
                      </span>
                    </div>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                      {userNotifications.filter(n => !n.isRead).slice(0, 8).map((notif) => (
                        <div
                          key={notif._id}
                          onClick={async () => {
                            try {
                              await markNotificationAsRead(notif._id);
                            } catch (err) {
                              console.error("Lỗi đánh dấu đã đọc:", err);
                            }
                            setShowPopover(false);
                            if (notif.link) {
                              if (notif.link.startsWith('/')) {
                                navigate(notif.link);
                              } else {
                                window.location.href = notif.link;
                              }
                            }
                          }}
                          className="p-2 rounded-lg text-xs cursor-pointer transition-all border flex items-start gap-2 bg-emerald-50/80 border-emerald-300 hover:bg-emerald-100 text-slate-800 shadow-xs group"
                        >
                          <span className="text-emerald-600 text-sm mt-0.5 flex-shrink-0 font-bold">✓</span>
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-slate-900 leading-snug line-clamp-2">
                              {notif.message}
                            </div>
                            <span className="text-[10px] text-slate-400 block mt-0.5">
                              {notif.createdAt ? dayjs(notif.createdAt).format("DD/MM/YYYY HH:mm") : ""}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0 mt-0.5">
                            <Tooltip title="Đánh dấu đã xem">
                              <Button
                                size="small"
                                type="text"
                                icon={<CheckOutlined className="text-xs text-slate-400 group-hover:text-emerald-600" />}
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  await markNotificationAsRead(notif._id);
                                }}
                                className="h-5 w-5 min-w-[20px] p-0 flex items-center justify-center hover:bg-emerald-200/50 rounded"
                              />
                            </Tooltip>
                            <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            }
            title={
              <div className="flex items-center justify-between gap-4 py-0.5">
                <span className="font-semibold text-slate-800">Thông báo mới</span>
                {((userNotifications && userNotifications.filter(n => !n.isRead).length > 0) || unreadNotificationCount > 0) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      markAllNotificationsAsRead();
                    }}
                    className="text-[11px] text-blue-600 hover:text-blue-800 hover:underline cursor-pointer border-none bg-transparent p-0 font-medium"
                  >
                    Đã đọc tất cả
                  </button>
                )}
              </div>
            }
            trigger="click"
            open={showPopover}
            onOpenChange={(open) => {
              setShowPopover(open);
              if (open) {
                setTimeout(() => {
                  setShowPopover(false);
                }, 7000);
              }
            }}
          >
            <Badge count={totalNotifications} size="small" offset={[-5, 5]}>
              <BellOutlined className={`text-white text-xl cursor-pointer transition-all ${showPopover ? "shake" : ""}`} />
            </Badge>
          </Popover>

          {/* Chỉ báo ngoại tuyến Offline Mode */}
          {!isOnline && (
            <Tooltip title="Đang ở chế độ ngoại tuyến (Offline Mode) - Một số tính năng tải từ bộ nhớ đệm">
              <span className="bg-amber-500 text-white text-[11px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                Ngoại tuyến
              </span>
            </Tooltip>
          )}

        {!isMobile && (
          <span className="font-bold text-white">{userName}</span>
        )}
        <Dropdown
          menu={{ items: menuItems, onClick: handleMenuClick }}
          placement="bottomRight"
          trigger={["click"]}
        >
          <div className="flex items-center space-x-2 cursor-pointer hover:bg-white/10 rounded px-3 py-2 transition-colors">
            {isMobile && (
              <span className="font-bold text-white text-sm">{userName}</span>
            )}
            <Avatar
              src={avatarUrl}
              style={{ backgroundColor: "#87d068", cursor: "pointer" }}
              icon={<UserOutlined />}
              size={isMobile ? "default" : "large"}
            />
          </div>
        </Dropdown>
      </div>
    </Header>
  );
};

AppHeader.propTypes = {
  onMenuClick: PropTypes.func.isRequired,
};

export default AppHeader;
