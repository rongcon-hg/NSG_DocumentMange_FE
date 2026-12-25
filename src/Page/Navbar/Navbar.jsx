/* eslint-disable no-unused-vars */
import React, { useEffect, useState } from "react";
import { Menu, Badge, Button, Popover, Drawer } from "antd";
import { DashboardOutlined, FileTextOutlined, TeamOutlined, AppstoreAddOutlined, MenuFoldOutlined, MenuUnfoldOutlined, EditOutlined, ProjectOutlined, LineChartOutlined, BellOutlined, BarChartOutlined, CloseOutlined, TrophyOutlined, ReadOutlined, AuditOutlined, GlobalOutlined, LinkOutlined, CalendarOutlined, FolderOpenOutlined, MessageOutlined, RobotOutlined, SafetyCertificateOutlined, VideoCameraOutlined, FileWordOutlined, CarOutlined } from "@ant-design/icons";
import { Link, useLocation } from "react-router-dom";
import Cookies from "js-cookie";
import { useNotificationContext } from "../../context/NotificationContext.jsx";
import { getPendingRepliesForRecipient, getInReviewReplyCount } from "../../api/repliedDocApi.js";
import { getDeadlineStatusCounts } from "../../api/documentApi.js";
import { getUserInfo } from "../../api/auth.js";
import { isBghUser, isHieuTruongUser, isCapTruongUser, isCapPhoUser } from "../../utils/userClassification.js";
import { getExternalMenusApi } from "../../api/externalMenuApi.js";
import { getPendingWorkScheduleCount } from "../../api/workScheduleApi.js";
import { useTheme } from "../../context/ThemeContext.jsx";
import { TetSidebarOverlay } from "../../components/TetDecorations.jsx";
import { isFestiveThemePreset } from "../../utils/seasonalEvents.js";
import citySkyline from "../../assets/sidebar-city-skyline.png";
import "./bell.css";
import PWAInstallAndNotify from "../../components/PWA/PWAInstallAndNotify.jsx";
import PropTypes from "prop-types";

const Sidebar = ({ mobileOpen, onMobileClose, onMenuItemClick }) => {
  const location = useLocation();
  const [openKeys, setOpenKeys] = useState([]);
  const { 
    unreadDocCount, 
    myPendingReplyCount, 
    userRole, 
    userId, 
    todoTaskCount, 
    inProgressTaskCount, 
    overdueTaskCount,
    emulationCounts,
    trainingPendingCount,
    trainingReportConfirmCount,
    onlineRecordPendingCount,
    workSchedulePendingCount: contextWorkScheduleCount,
    vehiclePendingCount: contextVehiclePendingCount,
    approvalDocPendingCount,
    pl1bPendingCount,
  } = useNotificationContext();
  const { theme } = useTheme();
  const [totalPendingReplies, setTotalPendingReplies] = useState(0);
  const [bghInReviewCount, setBghInReviewCount] = useState(0);
  const [deadlineCounts, setDeadlineCounts] = useState({ soonCount: 0, dueTodayCount: 0, overdueCount: 0 });
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showPopover, setShowPopover] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [currentUserData, setCurrentUserData] = useState(null);
  const [userDepartmentCode, setUserDepartmentCode] = useState(null);
  const [externalMenus, setExternalMenus] = useState([]);
  const [workSchedulePendingCount, setWorkSchedulePendingCount] = useState(0);

  // Sync with context count
  useEffect(() => {
    if (contextWorkScheduleCount !== undefined) {
      setWorkSchedulePendingCount(contextWorkScheduleCount);
    }
  }, [contextWorkScheduleCount]);

  const isAdmin = userRole === "admin" || userRole === "manager" || currentUserData?.role === "admin" || currentUserData?.role === "manager";
  const isRealAdmin = userRole === "admin" || currentUserData?.role === "admin";
  const isManager = userRole === "manager" || currentUserData?.role === "manager";
  const isActualBGH = isBghUser(currentUserData) || userRole === "bgh" || userDepartmentCode === "BGH";
  const isBGH = isActualBGH || isAdmin;

  // Quyền phân loại người dùng:
  const isCapTruong =
    !isActualBGH &&
    !isAdmin &&
    isCapTruongUser(currentUserData);

  const isCapPho =
    !isActualBGH &&
    !isAdmin &&
    !isCapTruong &&
    isCapPhoUser(currentUserData);

  // Nhóm quyền GV-CV (Giáo viên - Chuyên viên / GV-VC):
  const isGvCv =
    userRole === "chuyenvien" ||
    currentUserData?.role === "chuyenvien" ||
    (!isActualBGH && !isAdmin && !isCapTruong && !isCapPho);

  const isChuyenVien = isGvCv;
  const isStaff = !isGvCv && ["bgh", "staff", "cappho", "captruong"].includes(userRole);

  // Mọi vai trò đều có thể truy cập phân hệ Thi đua - Khen thưởng (để Thêm & Tra cứu thành tích)
  const canAccessEmulation = true;

  // Ban Giám hiệu và Chuyên viên không hiển thị menu "Đề nghị"
  const canSeeRegisterMenu = (isAdmin || isCapTruong || isCapPho) && !isActualBGH && !isChuyenVien;

  // Danh sách đề nghị và Thống kê báo cáo dành cho BGH, Manager, Cấp trưởng và Cấp phó (ẩn với Chuyên viên)
  const canSeeListAndReport = !isChuyenVien;

  // Quyền xem Kế hoạch quý: Dành cho tất cả Manager, Cấp trưởng, Cấp phó và Ban Giám hiệu
  const canSeeQuarterlyPlan = isAdmin || isManager || isActualBGH || isCapTruong || isCapPho;

  // Fetch user department info
  useEffect(() => {
    const fetchUserDepartment = async () => {
      if (userId) {
        try {
          const response = await getUserInfo(userId);
          if (response.success && response.data) {
            setCurrentUserData(response.data);
            const department = response.data.department;
            const departmentCode = typeof department === "object" ? department.departmentCode : null;
            // Chỉ set nếu departmentCode là "BGH"
            setUserDepartmentCode(departmentCode === "BGH" ? "BGH" : null);
          } else {
            setCurrentUserData(null);
            setUserDepartmentCode(null);
          }
        } catch (error) {
          console.error("Error fetching user department:", error);
          setCurrentUserData(null);
          setUserDepartmentCode(null);
        }
      }
    };
    fetchUserDepartment();
  }, [userId]);

  // Check if mobile screen
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Fetch pending replies
  useEffect(() => {
    let interval;
    let lastFetchedAt = 0;
    const fetchPendingReplies = async () => {
      if ((isAdmin || isManager) && userId) {
        lastFetchedAt = Date.now();
        try {
          const count = await getPendingRepliesForRecipient(userId);
          setTotalPendingReplies(count);
        } catch (error) {
          setTotalPendingReplies(0);
        }
      }
    };

    fetchPendingReplies();
    interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchPendingReplies();
    }, 60000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && Date.now() - lastFetchedAt >= 15000) {
        fetchPendingReplies();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [userId, isAdmin, isManager]);

  // Fetch BGH in-review count
  useEffect(() => {
    let interval;
    const fetchBghInReviewCount = async () => {
      // Check if user is BGH (role === "bgh", departmentCode === "BGH", or is admin/manager)
      const isBGHUser = userRole === "bgh" || userDepartmentCode === "BGH" || isAdmin;
      if (isBGHUser && userId) {
        try {
          const count = await getInReviewReplyCount(userId);
          setBghInReviewCount(count);
        } catch (error) {
          setBghInReviewCount(0);
        }
      } else {
        setBghInReviewCount(0);
      }
    };

    fetchBghInReviewCount();
    interval = setInterval(fetchBghInReviewCount, 600000);

    return () => clearInterval(interval);
  }, [userId, userDepartmentCode, isAdmin]);

  // Show Popover when unread or pending exist
  useEffect(() => {
    if ((unreadDocCount > 0 || myPendingReplyCount > 0 || totalPendingReplies > 0 || bghInReviewCount > 0) && userId) {
      setShowPopover(true);

      const timer = setTimeout(() => {
        setShowPopover(false);
      }, 5000); // Hide after 5s

      return () => clearTimeout(timer);
    }
  }, [unreadDocCount, myPendingReplyCount, totalPendingReplies, bghInReviewCount, userId, isAdmin]);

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

  // Fetch danh sách menu liên kết ngoài (chỉ khi đã đăng nhập)
  useEffect(() => {
    const fetchExternalMenus = async () => {
      const token = Cookies.get("accessToken");
      if (!token) return;
      try {
        const res = await getExternalMenusApi(false);
        if (res && res.success) {
          setExternalMenus(res.data || []);
        }
      } catch (error) {
        console.error("Lỗi khi tải menu liên kết ngoài:", error);
      }
    };

    fetchExternalMenus();
  }, []);

  // Fetch pending work schedule count
  useEffect(() => {
    let interval;
    const fetchPendingSchedule = async () => {
      if (userId) {
        try {
          const res = await getPendingWorkScheduleCount();
          if (res && res.success) {
            setWorkSchedulePendingCount(res.data?.count || 0);
          }
        } catch (error) {
          setWorkSchedulePendingCount(0);
        }
      }
    };

    fetchPendingSchedule();
    interval = setInterval(fetchPendingSchedule, 300000);

    return () => clearInterval(interval);
  }, [userId]);

  // Show Popover when there are notifications
  useEffect(() => {
    const hasPendingReply = !isGvCv && (isAdmin ? totalPendingReplies > 0 : myPendingReplyCount > 0);
    if ((deadlineCounts.soonCount > 0 || deadlineCounts.dueTodayCount > 0 || deadlineCounts.overdueCount > 0 || hasPendingReply || bghInReviewCount > 0) && userId) {
      setShowPopover(true);
      const timer = setTimeout(() => setShowPopover(false), 5000 );
      return () => clearTimeout(timer);
    }
  }, [deadlineCounts, myPendingReplyCount, totalPendingReplies, bghInReviewCount, userId, isGvCv, isAdmin]);

  const toggleSidebar = () => {
    setIsCollapsed(!isCollapsed);
  };

  // Hiển thị số thông báo thi đua:
  // - Admin: Tổng số đang chờ duyệt của trường
  // - Hiệu trưởng: Số chờ BGH duyệt
  // - Manager: Số chờ Manager duyệt
  // - Cấp trưởng / Cấp phó: Hiển thị số hồ sơ của đơn vị mình đang gửi (hoặc bị từ chối cần chỉnh sửa)
  // - Chuyên viên / Giáo viên (isChuyenVien): Không có menu Danh sách đề nghị nên không hiển thị badge
  const isHieuTruong = isHieuTruongUser(currentUserData);
  const isLeader = isCapTruong || isCapPho;
  const emulationPendingCount = isChuyenVien
    ? 0
    : (isAdmin && !isManager
        ? (emulationCounts?.pendingForManager || 0) + (emulationCounts?.pendingForBGH || 0)
        : ((isHieuTruong || isActualBGH)
            ? (emulationCounts?.pendingForBGH || 0)
            : (isManager
                ? (emulationCounts?.pendingForManager || 0)
                : ((emulationCounts?.pendingForUser || 0) > 0 
                    ? (emulationCounts?.pendingForUser || 0) 
                    : (emulationCounts?.rejectedForUser || 0)))));

  const createLinkItem = (path, label, badgeCount = null) => {
    const count = Number(badgeCount);
    const hasCount = badgeCount !== null && !isNaN(count) && count > 0;
    return {
      key: path,
      label: (
        <Link to={path} className="flex justify-between items-center w-full">
          <span>{label}</span>
          {hasCount && (
            <Badge className="mr-5" count={count} overflowCount={99} size="small" offset={[5, 0]} />
          )}
        </Link>
      ),
    };
  };

  // Tính tổng số lượng cần báo cho menu Văn bản
  const pendingReplyBadgeCount = isGvCv ? 0 : (isAdmin ? (totalPendingReplies || 0) : (myPendingReplyCount || 0));
  const bghReviewBadgeCount = isBGH || userDepartmentCode === "BGH" || isAdmin ? (bghInReviewCount || 0) : 0;
  const documentNotificationCount = (unreadDocCount || 0) + pendingReplyBadgeCount + bghReviewBadgeCount;

  const createGroupLabel = (title) => {
    if (isCollapsed && !isMobile) return null;
    return (
      <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300/80 px-1 select-none">
        {title}
      </span>
    );
  };

  const menuItems = [
    // === NHÓM 1: VĂN BẢN - CÔNG VIỆC ===
    {
      type: "group",
      key: "group-work",
      label: createGroupLabel("Văn bản - Công việc"),
      children: [
        { key: "/", icon: <DashboardOutlined />, label: <Link to="/">Dashboard</Link> },
        {
          key: "/documents",
          icon: <FileTextOutlined />,
          label: (
            <div className="flex items-center justify-between w-full">
              <span className="truncate">Văn bản</span>
              {documentNotificationCount > 0 && (
                <Badge count={documentNotificationCount} size="small" overflowCount={99} className="mr-5 shrink-0" />
              )}
            </div>
          ),
          children: [
            createLinkItem("/documents/ReceivedDocumentList", "Văn bản đến", unreadDocCount),
            ...(isAdmin
              ? [
                createLinkItem("/documents/SentDocumentList", "Tất cả văn bản"),
                { key: "/documents/create", label: <Link to="/documents/create">Ban hành văn bản</Link> },
              ]
              : []),
            // Đường phân cách giữa Ban hành văn bản và VB trình ký (nếu có menu trình ký)
            ...(!isGvCv ? [{ type: "divider" }] : []),
            // Menu con của phần Văn bản trình ký
            ...(!isGvCv
              ? (userDepartmentCode === "BGH" && !isAdmin
                  ? [createLinkItem("/bgh-review", "BGH xét duyệt", bghInReviewCount)]
                  : [
                      createLinkItem("/getAllRepliedDoc", "Tất cả VB trình ký", isAdmin ? totalPendingReplies : myPendingReplyCount),
                      ...(!isManager && (isCapTruong || isCapPho || isRealAdmin) ? [{ key: "/replyDoc", label: <Link to="/replyDoc">Trình ký</Link> }] : []),
                      ...(isBGH && isAdmin ? [createLinkItem("/bgh-review", "BGH xét duyệt", bghInReviewCount)] : []),
                    ]
                )
              : []),
            // Menu Trợ lý AI Soạn thảo
            {
              key: "/documents/ai-drafter",
              label: (
                <Link to="/documents/ai-drafter" className="flex items-center justify-between w-full">
                  <span>Trợ lý AI Soạn thảo</span>
                  <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded font-medium border border-amber-500/30">AI</span>
                </Link>
              ),
            },
            // Đường phân cách giữa Trợ lý AI Soạn thảo và Báo cáo/Thống kê (nếu có menu báo cáo)
            ...(!isGvCv && !isActualBGH && (isAdmin || isCapTruong || isCapPho) ? [{ type: "divider" }] : []),
            // Toàn bộ menu con của Thống kê - Báo cáo
            ...(!isGvCv && !isActualBGH && (isAdmin || isCapTruong || isCapPho)
              ? [
                { key: "/report", label: <Link to="/report">Báo cáo</Link> },
                ...(isAdmin ? [{ key: "/Statistics", label: <Link to="/Statistics">Thống kê</Link> }] : []),
              ]
              : []),
          ],
        },
        {
          key: "/work-schedule",
          icon: <CalendarOutlined style={{ color: "#1890ff" }} />,
          label: (
            <Link to="/work-schedule" className="flex justify-between items-center w-full">
              <span>Lịch công tác</span>
              {workSchedulePendingCount > 0 && (isAdmin || isActualBGH) && (
                <Badge className="mr-5" count={workSchedulePendingCount} overflowCount={99} size="small" offset={[5, 0]} />
              )}
            </Link>
          ),
        },
        {
          key: "/vehicles",
          icon: <CarOutlined style={{ color: "#10b981" }} />,
          label: (
            <Link to="/vehicles" className="flex justify-between items-center w-full">
              <span>Phương tiện</span>
              {contextVehiclePendingCount > 0 && (
                <Badge className="mr-5" count={contextVehiclePendingCount} overflowCount={99} size="small" offset={[5, 0]} />
              )}
            </Link>
          ),
        },
        {
          key: "/meetings",
          icon: <VideoCameraOutlined style={{ color: "#6366f1" }} />,
          label: <Link to="/meetings">Phòng họp số</Link>,
        },
        {
          key: "/schedule-group",
          icon: <ProjectOutlined />,
          label: (
            <div className="flex items-center justify-between w-full">
              <span className="truncate">Công việc</span>
              {pl1bPendingCount > 0 && (
                <Badge count={pl1bPendingCount} size="small" overflowCount={99} className="mr-5 shrink-0" />
              )}
            </div>
          ),
          children: [
            createLinkItem("/schedule/all", "Tất cả công việc"),
            createLinkItem("/schedule/create", "Tạo công việc"),
            createLinkItem("/schedule/todo", "Chưa làm", todoTaskCount),
            createLinkItem("/schedule/inprogress", "Đang làm", inProgressTaskCount),
            createLinkItem("/schedule/overdue", "Quá hạn", overdueTaskCount),
            createLinkItem("/schedule/done", "Hoàn thành"),
            ...((isAdmin || isManager)
              ? [createLinkItem("/schedule/gantt", "Tiến độ Gantt Chart")]
              : []),
            ...(canSeeQuarterlyPlan
              ? [createLinkItem("/schedule/quarterly-plan", "Kế hoạch quý")]
              : []),
            createLinkItem("/schedule/kpi", "Đánh giá & KPI"),
            createLinkItem("/schedule/report?type=IPCV", "Xuất DMCV → iCPV", pl1bPendingCount),
            ...((isAdmin || isManager)
              ? [createLinkItem("/schedule/focus-axes", "Quản lý trục kết quả")]
              : []),
          ],
        },
      ],
    },

    { type: "divider" },

    // === NHÓM 2: NGHIỆP VỤ ===
    {
      type: "group",
      key: "group-operations",
      label: createGroupLabel("Nghiệp vụ"),
      children: [
        {
          key: "/emulation",
          icon: <TrophyOutlined style={{ color: "#faad14" }} />,
          label: (
            <div className="flex items-center justify-between w-full">
              <span className="truncate">Thi đua - Khen thưởng</span>
              {emulationPendingCount > 0 && (
                <Badge 
                  count={emulationPendingCount} 
                  size="small" 
                  overflowCount={99} 
                  className="mr-5 shrink-0"
                />
              )}
            </div>
          ),
          children: [
            ...(canSeeRegisterMenu ? [createLinkItem("/emulation/register", "Đề nghị")] : []),
            ...(canSeeListAndReport
              ? [
                  createLinkItem("/emulation/list", "Danh sách đề nghị", emulationPendingCount),
                  createLinkItem("/emulation/report", "Thống kê - Báo cáo"),
                ]
              : []),
            createLinkItem("/emulation/achievements/add", "Thêm thành tích"),
            createLinkItem("/emulation/achievements", "Tra cứu thành tích"),
            ...(isAdmin
              ? [
                  createLinkItem("/emulation/titles", "Danh mục danh hiệu"),
                  createLinkItem("/emulation/documents", "Danh mục Hồ sơ"),
                ]
              : []),
          ],
        },
        ...(!isActualBGH
          ? [
            {
              key: "/training",
              icon: <ReadOutlined style={{ color: "#38bdf8" }} />,
              label: (
                <div className="flex items-center justify-between w-full">
                  <span className="truncate">Học tập bồi dưỡng</span>
                  {(trainingPendingCount + trainingReportConfirmCount) > 0 && (
                    <Badge count={trainingPendingCount + trainingReportConfirmCount} size="small" overflowCount={99} className="mr-5 shrink-0" />
                  )}
                </div>
              ),
              children: [
                createLinkItem("/training/register", "Đăng ký"),
                createLinkItem("/training/list", "Danh sách đăng ký", trainingPendingCount),
                createLinkItem("/training/result-report", "Báo cáo kết quả", trainingReportConfirmCount),
                createLinkItem("/training/report", "Báo cáo - Thống kê"),
              ],
            },
          ]
          : []),
        {
          key: "/online-records",
          icon: <AuditOutlined style={{ color: "#10b981" }} />,
          label: (
            <div className="flex items-center justify-between w-full">
              <span className="truncate">Hồ sơ trực tuyến</span>
              {onlineRecordPendingCount > 0 && (
                <Badge count={onlineRecordPendingCount} size="small" overflowCount={99} className="mr-5 shrink-0" />
              )}
            </div>
          ),
          children: [
            createLinkItem("/online-records/submit", "Gửi hồ sơ"),
            createLinkItem("/online-records/list", "Quản lý hồ sơ", onlineRecordPendingCount),
            ...(isAdmin
              ? [
                  createLinkItem("/online-records/categories", "Danh mục hồ sơ"),
                  createLinkItem("/online-records/attachment-types", "Danh mục file đính kèm"),
                ]
              : []),
          ],
        },
        {
          ...createLinkItem("/leave-management", "Quản lý nghỉ phép"),
          icon: <CalendarOutlined style={{ color: "#0ea5e9" }} />,
        },
      ],
    },

    { type: "divider" },

    // === NHÓM 3: TIỆN ÍCH ===
    {
      type: "group",
      key: "group-utilities",
      label: createGroupLabel("Tiện ích"),
      children: [
        {
          key: "/external-websites",
          icon: <GlobalOutlined style={{ color: "#38bdf8" }} />,
          label: "Website liên kết",
          children: externalMenus && externalMenus.length > 0
            ? externalMenus.map((item) => ({
                key: `/external-link-${item._id}`,
                icon: <LinkOutlined style={{ fontSize: "13px", color: "#38bdf8" }} />,
                label: (
                  <a
                    href={item.url}
                    target={item.openInNewTab ? "_blank" : "_self"}
                    rel="noopener noreferrer"
                    className="inline-block text-white hover:text-cyan-300 transition-colors"
                    style={{ color: "#ffffff", whiteSpace: "nowrap" }}
                  >
                    <span>{item.title}</span>
                  </a>
                ),
              }))
            : [
                {
                  key: "/external-websites-empty",
                  label: <span className="text-gray-300 italic text-sm">Chưa có liên kết</span>,
                  disabled: true,
                },
              ],
        },
        {
          key: "/signature",
          icon: <EditOutlined />,
          label: (
            <div className="flex items-center justify-between w-full">
              <span className="truncate">Trình ký & Ký số</span>
              {approvalDocPendingCount > 0 && (
                <Badge count={approvalDocPendingCount} size="small" overflowCount={99} className="mr-5 shrink-0" />
              )}
            </div>
          ),
          children: [
            createLinkItem("/approval-documents", "Hồ sơ trình ký", approvalDocPendingCount),
            { key: "/signature/sign", label: <Link to="/signature/sign">Ký nhanh văn bản</Link> },
            { key: "/signature/archive", label: <Link to="/signature/archive">Kho văn bản đã ký</Link> },
            { key: "/signature/verify", label: <Link to="/signature/verify">Kiểm tra chữ ký số</Link> },
            { key: "/signature/settings", label: <Link to="/signature/settings">Cấu hình chữ ký</Link> },
            ...(userRole === "admin" || userRole === "manager"
              ? [{ key: "/approval-workflows", label: <Link to="/approval-workflows">Cấu hình tuyến ký duyệt</Link> }]
              : []),
          ],
        },
        ...(!isActualBGH
          ? [
            {
              key: "/archives",
              icon: <FolderOpenOutlined style={{ color: "#eab308" }} />,
              label: <Link to="/archives">Kho Lưu Trữ Số</Link>,
            },
          ]
          : []),
        {
          key: "/legal-bases",
          icon: <SafetyCertificateOutlined style={{ color: "#38bdf8" }} />,
          label: <Link to="/legal-bases">Căn Cứ Pháp Luật</Link>,
        },
      ],
    },

    { type: "divider" },

    // === NHÓM 4: QUẢN LÝ ===
    {
      type: "group",
      key: "group-management",
      label: createGroupLabel("Quản lý"),
      children: [
        ...(isAdmin
          ? [
            {
              key: "/MenberManager",
              icon: <AppstoreAddOutlined />,
              label: "Quản lý",
              children: [
                { key: "/DepartmentForm", label: <Link to="/DepartmentForm">Quản lý phòng ban</Link> },
                { key: "/Position", label: <Link to="/Position">Quản lý Chức vụ</Link> },
                { key: "/Listusers", label: <Link to="/Listusers">Quản lý người dùng</Link> },
                { key: "/DocVariantPage", label: <Link to="/DocVariantPage">Quản lý loại văn bản</Link> },
                ...(isRealAdmin ? [{ key: "/DriveConfig", label: <Link to="/DriveConfig">Cấu hình Google Drive</Link> }] : []),
                { key: "/Units", label: <Link to="/Units">Cơ quan ban hành</Link> },
                { key: "/zalo-config", label: <Link to="/zalo-config">Cấu hình Zalo Bot</Link> },
                ...(isRealAdmin ? [
                  { key: "/ChatbotConfig", label: <Link to="/ChatbotConfig">Cấu hình AI Chatbot</Link> },
                  { key: "/BackupConfig", label: <Link to="/BackupConfig">Cấu hình sao lưu</Link> },
                  { key: "/SmtpConfig", label: <Link to="/SmtpConfig">Cài đặt SMTP Gmail</Link> },
                  { key: "/GoogleLoginConfig", label: <Link to="/GoogleLoginConfig">Cấu hình Google Login</Link> },
                  { key: "/unit-config", label: <Link to="/unit-config">Cấu hình đơn vị</Link> },
                  { key: "/external-menus", label: <Link to="/external-menus">Quản lý Menu</Link> },
                ] : []),
              ],
            },
          ]
          : []),
        { key: "/members", icon: <TeamOutlined />, label: <Link to="/members">Thông tin cá nhân</Link> },
      ],
    },
  ];

  // Tổng thông báo toàn hệ thống
  const totalNotifications = documentNotificationCount;

  // Lấy tất cả các submenu có thể đóng/mở (kể cả khi được bọc trong group)
  const getSubmenuItems = (items) => {
    let result = [];
    (items || []).forEach((item) => {
      if (!item) return;
      if (item.type === "group" && Array.isArray(item.children)) {
        result = result.concat(getSubmenuItems(item.children));
      } else if (item.children && Array.isArray(item.children) && item.type !== "divider") {
        result.push(item);
      }
    });
    return result;
  };

  const actualSubmenuItems = getSubmenuItems(menuItems);
  const rootSubmenuKeys = actualSubmenuItems.map((item) => item.key);

  // Tự động mở submenu chứa trang hiện tại khi vào trang hoặc chuyển trang
  useEffect(() => {
    const currentPath = location.pathname;
    const currentFull = location.pathname + (location.search || "");
    const parentItem = actualSubmenuItems.find((item) =>
      item?.children?.some((child) => {
        if (!child?.key || typeof child.key !== "string") return false;
        if (child.key === currentFull || child.key === currentPath) return true;
        const baseKey = child.key.split("?")[0];
        return baseKey && baseKey !== "/" && currentPath.startsWith(baseKey);
      })
    );
    if (parentItem) {
      setOpenKeys([parentItem.key]);
    }
  }, [location.pathname, location.search]);

  // Xử lý đóng menu cũ khi mở menu mới (Accordion mode - chỉ mở 1 menu tại 1 thời điểm)
  const handleOpenChange = (keys) => {
    const latestOpenKey = keys.find((key) => !openKeys.includes(key));
    if (rootSubmenuKeys.includes(latestOpenKey)) {
      setOpenKeys(latestOpenKey ? [latestOpenKey] : []);
    } else {
      setOpenKeys(keys);
    }
  };

  const sidebarContent = (
    <div 
      className="h-full text-white flex flex-col overflow-hidden app-sidebar-gradient relative"
      style={{ background: theme?.sidebarBg || "var(--app-sidebar-bg, linear-gradient(180deg, #0a2540 0%, #0f335a 50%, #154275 100%))" }}
    >
      {isFestiveThemePreset(theme?.preset) && <TetSidebarOverlay presetKey={theme?.preset} />}
      <div className={`flex items-center ${isCollapsed ? "flex-col gap-2 px-1 py-3" : "justify-between px-4 py-3"} border-b border-white/10 relative flex-shrink-0 z-10`}>
        {/* Bên trái nút Thu gọn/Mở rộng: Cài App & Bật tắt thông báo */}
        <div className="flex items-center min-w-0">
          <PWAInstallAndNotify isCollapsed={isCollapsed} isMobile={isMobile} />
        </div>

        {/* Nút Thu gọn/Mở rộng hoặc nút Đóng trên mobile */}
        <div className="flex items-center">
          {isMobile && (
            <Button
              type="text"
              icon={<CloseOutlined />}
              onClick={onMobileClose}
              className="text-white hover:text-cyan-300 text-lg"
              size="large"
            />
          )}
          {!isMobile && (
            <Button
              type="text"
              icon={isCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="text-white hover:text-cyan-300 flex items-center justify-center"
              style={{ fontSize: "16px" }}
              title={isCollapsed ? "Mở rộng thanh menu" : "Thu gọn thanh menu"}
            />
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden custom-sidebar-scrollbar relative z-10">
        <Menu
          mode="inline"
          theme="dark"
          inlineCollapsed={isMobile ? false : isCollapsed}
          defaultSelectedKeys={["/"]}
          selectedKeys={[location.pathname + (location.search || ""), location.pathname]}
          openKeys={isCollapsed && !isMobile ? undefined : openKeys}
          onOpenChange={handleOpenChange}
          className="w-full border-none pb-6"
          style={{ fontSize: "16px", fontWeight: "bold", background: "transparent" }}
          items={menuItems}
          onClick={(e) => {
            // Chỉ tự động ẩn menu trên mobile khi click vào menu item
            if (isMobile && onMenuItemClick && e.key !== "/") {
              onMenuItemClick();
            }
          }}
        />
      </div>

      {/* Hình ảnh skyline thành phố ở chân thanh menu */}
      <div 
        className="pointer-events-none select-none absolute bottom-0 left-0 right-0 overflow-hidden z-0"
        style={{
          height: isCollapsed ? "48px" : "80px",
          transition: "height 0.3s cubic-bezier(0.2, 0, 0, 1)",
        }}
      >
        <img
          src={citySkyline}
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover object-bottom"
          style={{
            opacity: 0.12,
            filter: "brightness(1.2)",
            maskImage: "linear-gradient(to top, rgba(0, 0, 0, 0.9) 25%, rgba(0, 0, 0, 0) 100%)",
            WebkitMaskImage: "linear-gradient(to top, rgba(0, 0, 0, 0.9) 25%, rgba(0, 0, 0, 0) 100%)",
          }}
        />
      </div>
    </div>
  );

  // Không hiển thị Sidebar nếu đang ở phòng họp số (/meetings/:id) để khách và đại biểu toàn quyền tập trung vào phiên họp
  if (location.pathname.startsWith("/meetings/")) {
    return null;
  }

  // Mobile drawer
  if (isMobile) {
     return (
       <Drawer
         title=""
         placement="left"
         onClose={onMobileClose}
         open={mobileOpen}
         width={280}
         styles={{ body: { padding: 0, height: "100%", overflow: "hidden" } }}
         bodyStyle={{ padding: 0, height: "100%", overflow: "hidden" }}
         className="mobile-sidebar-drawer"
         closable={false}
         maskClosable={true}
       >
         {sidebarContent}
       </Drawer>
     );
  }

  // Desktop sidebar
  return (
    <div 
      className="h-full text-white flex flex-col overflow-hidden app-sidebar-gradient" 
      style={{ 
        width: isCollapsed ? "80px" : "260px", 
        transition: "width 0.3s cubic-bezier(0.2, 0, 0, 1)",
        minWidth: isCollapsed ? "80px" : "260px",
        background: theme?.sidebarBg || "var(--app-sidebar-bg, linear-gradient(180deg, #0a2540 0%, #0f335a 50%, #154275 100%))"
      }}
    >
      {sidebarContent}
    </div>
  );
};

Sidebar.propTypes = {
  mobileOpen: PropTypes.bool.isRequired,
  onMobileClose: PropTypes.func.isRequired,
  onMenuItemClick: PropTypes.func,
};

export default Sidebar;
