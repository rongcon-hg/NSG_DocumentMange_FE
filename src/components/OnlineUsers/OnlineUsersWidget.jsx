import { useState, useEffect, useRef } from "react";
import { Popover, Avatar, Badge, Spin, Tooltip, Input } from "antd";
import {
  TeamOutlined,
  ReloadOutlined,
  SearchOutlined,
  MessageOutlined,
  SoundOutlined,
  AudioMutedOutlined,
} from "@ant-design/icons";
import axiosInstance from "../../api/axiosInstance";
import Cookies from "js-cookie";
import DirectChatBox from "../Chat/DirectChatBox";
import {
  initChatAudioUnlock,
  isChatSoundEnabled,
  setChatSoundEnabled,
  playNewMessageSound,
} from "../../utils/chatNotificationSound";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8081";

// Chuẩn hóa đường dẫn Avatar từ cơ sở dữ liệu
const getFullAvatarUrl = (avatar) => {
  if (!avatar) return null;
  if (typeof avatar === "string") {
    if (avatar.startsWith("http://") || avatar.startsWith("https://") || avatar.startsWith("data:")) {
      return avatar;
    }
    if (avatar.startsWith("/")) {
      return `${API_URL}${avatar}`;
    }
    return `${API_URL}/authen/avatar/${avatar}`;
  }
  if (typeof avatar === "object") {
    if (avatar.fileId) return `${API_URL}/authen/avatar/${avatar.fileId}`;
    if (avatar.url) {
      if (avatar.url.startsWith("http://") || avatar.url.startsWith("https://") || avatar.url.startsWith("data:")) {
        return avatar.url;
      }
      return `${API_URL}${avatar.url.startsWith("/") ? "" : "/"}${avatar.url}`;
    }
  }
  return null;
};

// Tạo chữ viết tắt từ tên người dùng (ví dụ: "Nguyễn Văn Luyện" -> "NL")
const getInitials = (name) => {
  if (!name) return "U";
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "U";
  if (words.length === 1) return words[0].substring(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
};

// Màu sắc tươi sáng ngẫu nhiên theo tên để phân biệt khi chưa có ảnh đại diện
const getAvatarColor = (name) => {
  if (!name) return "#10b981";
  const colors = [
    "#2563eb", // blue
    "#7c3aed", // violet
    "#059669", // emerald
    "#d97706", // amber
    "#e11d48", // rose
    "#0891b2", // cyan
    "#4f46e5", // indigo
    "#0d9488", // teal
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
};

// Định dạng thời gian hoạt động lần cuối cho người dùng ngoại tuyến
const formatLastSeen = (lastActive) => {
  if (!lastActive) return "Ngoại tuyến";
  const date = new Date(lastActive);
  if (Number.isNaN(date.getTime())) return "Ngoại tuyến";
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return "Vừa mới hoạt động";
  if (diffMin < 60) return `Hoạt động ${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `Hoạt động ${diffHour} giờ trước`;
  return `Hoạt động ${date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}`;
};

const OnlineUsersWidget = () => {
  const [data, setData] = useState({ totalOnline: 0, users: [] });
  const [allContacts, setAllContacts] = useState([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("online"); // "online" | "offline"
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [chatSessions, setChatSessions] = useState([]); // Danh sách các phiên chat đang mở
  const [unreadSummary, setUnreadSummary] = useState({
    totalUnread: 0,
    unreadByPartner: {},
    recentChatMap: {},
    partners: {},
  });
  const lastContactsFetchRef = useRef(0);
  const [isMobile, setIsMobile] = useState(
    typeof window !== "undefined" ? window.innerWidth < 640 : false
  );
  const [windowWidth, setWindowWidth] = useState(
    typeof window !== "undefined" ? window.innerWidth : 1200
  );
  const timerRef = useRef(null);
  const unreadTimerRef = useRef(null);
  const lastHeartbeatAtRef = useRef(0);
  const lastUnreadAtRef = useRef(0);
  const prevTotalUnreadRef = useRef(null);
  const [soundEnabled, setSoundEnabled] = useState(() => isChatSoundEnabled());

  // Lấy current user từ cookie & token nếu có
  const currentUser = (() => {
    try {
      const cookieUser = Cookies.get("currentUser");
      const token = Cookies.get("accessToken");
      let uid = null;
      let uname = null;
      let urole = null;

      if (token) {
        try {
          const parts = token.split(".");
          if (parts.length === 3) {
            const payload = JSON.parse(atob(parts[1]));
            uid = payload.userId || payload.id;
            urole = payload.role;
          }
        } catch { /* ignore invalid jwt */ }
      }

      if (cookieUser) {
        try {
          const parsed = JSON.parse(cookieUser);
          if (parsed && typeof parsed === "object") {
            uid = uid || parsed._id || parsed.id;
            uname = parsed.name;
          } else {
            uname = decodeURIComponent(cookieUser);
          }
        } catch {
          uname = decodeURIComponent(cookieUser);
        }
      }

      return {
        _id: uid,
        id: uid,
        name: uname,
        role: urole,
      };
    } catch {
      return null;
    }
  })();

  const currentUserId = currentUser?._id || currentUser?.id;
  const localAvatar = typeof localStorage !== "undefined" ? localStorage.getItem("user_avatar_url") : null;

  const fetchUnreadMessages = async () => {
    lastUnreadAtRef.current = Date.now();
    try {
      const res = await axiosInstance.get("/api/messages/unread-summary");
      if (res.data?.success) {
        const nextTotal = res.data.totalUnread || 0;
        if (prevTotalUnreadRef.current !== null && nextTotal > prevTotalUnreadRef.current) {
          playNewMessageSound();
        }
        prevTotalUnreadRef.current = nextTotal;

        setUnreadSummary({
          totalUnread: nextTotal,
          unreadByPartner: res.data.unreadByPartner || {},
          recentChatMap: res.data.recentChatMap || {},
          partners: res.data.partners || {},
        });
      }
    } catch {
      // ignore
    }
  };

  const fetchAllContacts = async (force = false) => {
    const now = Date.now();
    if (!force && allContacts.length > 0 && now - lastContactsFetchRef.current < 45000) {
      return;
    }
    lastContactsFetchRef.current = now;
    setContactsLoading(true);
    try {
      const res = await axiosInstance.get(`/authen/chat-contacts${force ? "?force=true" : ""}`);
      if (res.data?.success && Array.isArray(res.data.users)) {
        setAllContacts(res.data.users);
      }
    } catch {
      // ignore
    } finally {
      setContactsLoading(false);
    }
  };

  const sendHeartbeat = async (isManual = false) => {
    lastHeartbeatAtRef.current = Date.now();
    if (isManual) setLoading(true);
    try {
      let res;
      try {
        res = await axiosInstance.post("/authen/heartbeat");
      } catch {
        res = await axiosInstance.get("/authen/online-users");
      }

      if (res && res.data?.success) {
        const serverUsers = res.data.users || [];
        const serverTotal = res.data.totalOnline || serverUsers.length;
        setData({
          totalOnline: Math.max(serverTotal, currentUser ? 1 : 0),
          users: serverUsers,
        });
      }

      // Kèm lấy thống kê tin nhắn chưa đọc & gần nhất
      fetchUnreadMessages();
    } catch (error) {
      if (isManual) {
        console.error("Lỗi cập nhật người dùng online:", error);
      }
    } finally {
      if (isManual) setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      setData((prev) => ({
        ...prev,
        totalOnline: Math.max(prev.totalOnline, 1),
      }));
    }

    sendHeartbeat();

    // Heartbeat định kỳ mỗi 30 giây (tạm dừng khi tab ẩn để giảm tải CPU/RAM VPS)
    timerRef.current = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      sendHeartbeat();
    }, 30000);

    // Quét tin nhắn mới mỗi 15 giây khi tab đang mở (tạm dừng khi tab ẩn)
    unreadTimerRef.current = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchUnreadMessages();
    }, 15000);

    const handleResize = () => {
      if (typeof window !== "undefined") {
        setIsMobile(window.innerWidth < 640);
        setWindowWidth(window.innerWidth);
      }
    };
    window.addEventListener("resize", handleResize);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        const now = Date.now();
        if (now - lastHeartbeatAtRef.current >= 10000) {
          sendHeartbeat();
        } else if (now - lastUnreadAtRef.current >= 5000) {
          fetchUnreadMessages();
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const removeAudioUnlock = initChatAudioUnlock();

    return () => {
      removeAudioUnlock();
      if (timerRef.current) clearInterval(timerRef.current);
      if (unreadTimerRef.current) clearInterval(unreadTimerRef.current);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Danh sách hiển thị: nếu server chưa kịp trả về nhưng user đang đăng nhập thì hiển thị user hiện tại
  const rawUsers =
    data.users && data.users.length > 0
      ? data.users
      : currentUser
      ? [
          {
            _id: currentUserId,
            name: currentUser.name || "Bạn",
            position: currentUser.role === "admin" ? "Quản trị viên" : "Cán bộ",
            department: currentUser.role === "admin" ? "Ban Quản trị" : "Đang kết nối",
            avatar: localAvatar || "",
            lastActive: new Date(),
          },
        ]
      : [];

  const displayCount = Math.max(data.totalOnline || 0, rawUsers.length, currentUser ? 1 : 0);

  const onlineIdSet = new Set(rawUsers.map((u) => String(u._id)));

  // Gộp danh sách ngoại tuyến từ danh bạ + các đối tác có lịch sử chat / tin nhắn chưa đọc
  const offlineUsersMap = new Map();
  allContacts.forEach((u) => {
    const uid = String(u._id);
    if (!onlineIdSet.has(uid) && (!currentUserId || uid !== String(currentUserId))) {
      offlineUsersMap.set(uid, u);
    }
  });
  Object.values(unreadSummary.partners || {}).forEach((u) => {
    if (!u?._id) return;
    const uid = String(u._id);
    if (!onlineIdSet.has(uid) && (!currentUserId || uid !== String(currentUserId)) && !offlineUsersMap.has(uid)) {
      offlineUsersMap.set(uid, u);
    }
  });
  const rawOfflineUsers = Array.from(offlineUsersMap.values());

  // Đếm số tin nhắn chưa đọc theo từng nhóm Online / Ngoại tuyến
  let onlineUnreadCount = 0;
  let offlineUnreadCount = 0;
  Object.entries(unreadSummary.unreadByPartner || {}).forEach(([partnerId, cnt]) => {
    const count = Number(cnt) || 0;
    if (count <= 0) return;
    if (onlineIdSet.has(String(partnerId))) {
      onlineUnreadCount += count;
    } else {
      offlineUnreadCount += count;
    }
  });

  const filterAndSortUsers = (list, prioritizeSelf = true) => {
    const term = search.trim().toLowerCase();
    const filtered = term
      ? list.filter(
          (u) =>
            u.name?.toLowerCase().includes(term) ||
            u.department?.toLowerCase().includes(term) ||
            u.position?.toLowerCase().includes(term) ||
            u.email?.toLowerCase().includes(term)
        )
      : list;

    return [...filtered].sort((a, b) => {
      if (prioritizeSelf) {
        const isMeA =
          (currentUserId && String(a._id) === String(currentUserId)) ||
          (currentUser?.name && a.name === currentUser.name);
        const isMeB =
          (currentUserId && String(b._id) === String(currentUserId)) ||
          (currentUser?.name && b.name === currentUser.name);

        if (isMeA) return -1;
        if (isMeB) return 1;
      }

      const unreadA = unreadSummary.unreadByPartner?.[a._id] || 0;
      const unreadB = unreadSummary.unreadByPartner?.[b._id] || 0;

      if (unreadA > 0 || unreadB > 0) {
        if (unreadA > 0 && unreadB === 0) return -1;
        if (unreadB > 0 && unreadA === 0) return 1;
        if (unreadA !== unreadB) return unreadB - unreadA;
      }

      const recentA = unreadSummary.recentChatMap?.[a._id]?.lastMessageAt;
      const recentB = unreadSummary.recentChatMap?.[b._id]?.lastMessageAt;

      if (recentA && recentB) {
        return new Date(recentB) - new Date(recentA);
      }
      if (recentA && !recentB) return -1;
      if (!recentA && recentB) return 1;

      return (a.name || "").localeCompare(b.name || "", "vi");
    });
  };

  const sortedOnlineUsers = filterAndSortUsers(rawUsers, true);
  const sortedOfflineUsers = filterAndSortUsers(rawOfflineUsers, false);
  const currentTabUsers = activeTab === "online" ? sortedOnlineUsers : sortedOfflineUsers;
  const isCurrentTabLoading = activeTab === "online" ? loading : contactsLoading && allContacts.length === 0;

  const handleOpenChat = (u) => {
    const isMe =
      (currentUserId && String(u._id) === String(currentUserId)) ||
      (currentUser?.name && u.name === currentUser.name);

    if (isMe) return;

    setChatSessions((prev) => {
      const idx = prev.findIndex((s) => String(s.partner._id) === String(u._id));
      if (idx >= 0) {
        // Đã có trong danh sách: mở rộng (un-minimize) và đưa lên vị trí ưu tiên
        const updated = [...prev];
        const existing = { ...updated[idx], isMinimized: false };
        updated.splice(idx, 1);
        return [existing, ...updated];
      }

      // Tối đa cửa sổ mở rộng cùng lúc tùy kích thước màn hình
      const maxExpanded = isMobile
        ? 1
        : Math.max(1, Math.min(3, Math.floor((windowWidth - 160) / 322)));
      const expandedCount = prev.filter((s) => !s.isMinimized).length;

      let next = [...prev];
      if (expandedCount >= maxExpanded) {
        // Tự động thu nhỏ cửa sổ cũ để nhường chỗ
        let count = 0;
        next = next.map((s) => {
          if (!s.isMinimized && count < expandedCount - maxExpanded + 1) {
            count++;
            return { ...s, isMinimized: true };
          }
          return s;
        });
      }

      // Giới hạn tối đa 4 phiên cùng lúc
      if (next.length >= 4) {
        next = next.slice(0, 3);
      }

      return [{ partner: u, isMinimized: false }, ...next];
    });

    setOpen(false);
  };

  const handleCloseChat = (partnerId) => {
    setChatSessions((prev) => prev.filter((s) => String(s.partner._id) !== String(partnerId)));
  };

  const handleToggleMinimize = (partnerId) => {
    setChatSessions((prev) =>
      prev.map((s) => {
        if (String(s.partner._id) === String(partnerId)) {
          const willExpand = s.isMinimized;
          if (willExpand) {
            setOpen(false); // Ẩn danh sách online xuống khi mở rộng khung chat
          }
          return { ...s, isMinimized: !s.isMinimized };
        }
        return s;
      })
    );
  };

  const popoverContent = (
    <div className="w-[calc(100vw-32px)] sm:w-[325px] max-w-[325px] text-xs">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-gray-100">
        <div className="flex items-center gap-1.5 font-semibold text-gray-800 text-sm truncate min-w-0">
          <TeamOutlined className="text-emerald-500 flex-shrink-0" />
          <span className="truncate">Nhắn tin nội bộ</span>
          {unreadSummary.totalUnread > 0 && (
            <Badge
              count={unreadSummary.totalUnread}
              overflowCount={99}
              style={{ backgroundColor: "#ef4444", fontSize: "10px", fontWeight: "bold" }}
            />
          )}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <Tooltip title={soundEnabled ? "Tắt âm thanh thông báo tin nhắn" : "Bật âm thanh thông báo & nghe thử"}>
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                setChatSoundEnabled(next);
                if (next) {
                  playNewMessageSound({ force: true });
                }
              }}
              className={`p-1 rounded transition-colors flex-shrink-0 ${
                soundEnabled
                  ? "text-emerald-600 hover:bg-emerald-50"
                  : "text-gray-400 hover:text-gray-600 hover:bg-gray-100"
              }`}
            >
              {soundEnabled ? <SoundOutlined /> : <AudioMutedOutlined />}
            </button>
          </Tooltip>
          <Tooltip title="Làm mới danh sách">
            <button
              type="button"
              onClick={() => {
                sendHeartbeat(true);
                fetchAllContacts(true);
              }}
              className="p-1 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded transition-colors flex-shrink-0"
            >
              <ReloadOutlined spin={loading || contactsLoading} />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* 2 Tabs: Trực tuyến | Ngoại tuyến */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-gray-100 rounded-lg mb-2">
        <button
          type="button"
          onClick={() => setActiveTab("online")}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[11px] font-semibold transition-all ${
            activeTab === "online"
              ? "bg-white text-emerald-700 shadow-sm"
              : "text-gray-600 hover:text-gray-800"
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0"></span>
          <span>Trực tuyến ({displayCount})</span>
          {onlineUnreadCount > 0 && (
            <span className="min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold inline-flex items-center justify-center">
              {onlineUnreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("offline");
            fetchAllContacts(false);
          }}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[11px] font-semibold transition-all ${
            activeTab === "offline"
              ? "bg-white text-slate-800 shadow-sm"
              : "text-gray-600 hover:text-gray-800"
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-slate-400 flex-shrink-0"></span>
          <span>Ngoại tuyến ({rawOfflineUsers.length})</span>
          {offlineUnreadCount > 0 && (
            <span className="min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold inline-flex items-center justify-center animate-pulse">
              {offlineUnreadCount}
            </span>
          )}
        </button>
      </div>

      {activeTab === "online" && offlineUnreadCount > 0 && (
        <div
          onClick={() => {
            setActiveTab("offline");
            fetchAllContacts(false);
          }}
          className="mb-2 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-center justify-between cursor-pointer hover:bg-amber-100/80 transition-colors"
        >
          <span>Có <b>{offlineUnreadCount}</b> tin nhắn chưa đọc từ người ngoại tuyến</span>
          <span className="font-semibold text-amber-700 underline ml-1 flex-shrink-0">Xem ngay</span>
        </div>
      )}

      <div className="text-gray-500 mb-2 text-[11px] leading-tight">
        {activeTab === "online"
          ? "Ưu tiên hiển thị người có tin nhắn mới hoặc nhắn tin gần nhất lên đầu"
          : "Người gửi tin nhắn lúc trước rồi offline sẽ nằm ở đầu tab này"}
      </div>

      {(activeTab === "offline" || rawUsers.length > 5) && (
        <div className="mb-2">
          <Input
            size="small"
            prefix={<SearchOutlined className="text-gray-400" />}
            placeholder="Tìm theo tên, chức vụ, đơn vị..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            allowClear
            className="text-xs rounded-md"
          />
        </div>
      )}

      {isCurrentTabLoading && currentTabUsers.length === 0 ? (
        <div className="py-6 flex flex-col items-center justify-center text-gray-400 gap-2">
          <Spin size="small" />
          <span>Đang tải thông tin...</span>
        </div>
      ) : currentTabUsers.length === 0 ? (
        <div className="py-6 text-center text-gray-400">
          {search
            ? "Không tìm thấy người dùng phù hợp"
            : activeTab === "online"
            ? "Chưa có người dùng nào khác online"
            : "Tất cả người dùng đều đang trực tuyến"}
        </div>
      ) : (
        <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1 divide-y divide-gray-50">
          {currentTabUsers.map((u) => {
            const isOnlineUser = onlineIdSet.has(String(u._id));
            const isMe =
              (currentUserId && String(u._id) === String(currentUserId)) ||
              (currentUser?.name && u.name === currentUser.name);

            const posDisplay =
              u.position && u.position !== "Chưa thiết lập"
                ? u.position
                : u.role === "admin"
                ? "Quản trị viên"
                : "Cán bộ";

            const deptDisplay =
              u.department && u.department !== "Chưa phân bổ"
                ? u.department
                : u.role === "admin"
                ? "Ban Quản trị"
                : "";

            const fullAvatar = getFullAvatarUrl(u.avatar) || (isMe ? localAvatar : null);
            const initials = getInitials(u.name);
            const avatarColor = getAvatarColor(u.name);
            const unreadCount = unreadSummary.unreadByPartner?.[u._id] || 0;
            const recentChat = unreadSummary.recentChatMap?.[u._id];

            const recentTimeStr = recentChat?.lastMessageAt
              ? new Date(recentChat.lastMessageAt).toLocaleTimeString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "";

            return (
              <div
                key={u._id}
                onClick={() => !isMe && handleOpenChat(u)}
                className={`pt-1.5 flex items-center gap-2.5 p-1.5 rounded-lg transition-all ${
                  isMe
                    ? "bg-emerald-50/70 cursor-default"
                    : unreadCount > 0
                    ? "bg-amber-50/90 border border-amber-300 hover:bg-amber-100/80 cursor-pointer shadow-sm group"
                    : recentChat
                    ? "bg-gray-50/70 hover:bg-emerald-50/60 cursor-pointer group"
                    : "hover:bg-emerald-50/60 cursor-pointer group"
                }`}
              >
                <div className="relative flex-shrink-0">
                  <Avatar
                    src={fullAvatar}
                    size={34}
                    style={{
                      backgroundColor: fullAvatar ? "#f3f4f6" : avatarColor,
                      color: "#ffffff",
                      fontWeight: 600,
                      fontSize: "12px",
                      border: "1.5px solid #ffffff",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                      opacity: isOnlineUser ? 1 : 0.85,
                    }}
                  >
                    {!fullAvatar && initials}
                  </Avatar>
                  <span
                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 border-2 border-white rounded-full ${
                      isOnlineUser ? "bg-emerald-500" : "bg-slate-400"
                    }`}
                  ></span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <span
                        className={`truncate text-xs transition-colors ${
                          unreadCount > 0
                            ? "font-bold text-amber-950"
                            : isOnlineUser
                            ? "font-semibold text-gray-800 group-hover:text-emerald-700"
                            : "font-semibold text-slate-700 group-hover:text-emerald-700"
                        }`}
                      >
                        {u.name}
                      </span>
                      {isMe && (
                        <span className="text-[10px] px-1.5 py-0.2 bg-emerald-100 text-emerald-700 rounded font-medium">
                          Bạn
                        </span>
                      )}
                    </div>
                    {recentTimeStr && (
                      <span className="text-[10px] text-gray-400 flex-shrink-0 font-normal">
                        {recentTimeStr}
                      </span>
                    )}
                  </div>

                  {/* Hiển thị tin nhắn gần nhất hoặc chức vụ/phòng ban */}
                  {unreadCount > 0 && recentChat?.lastMessageContent ? (
                    <div className="text-[11px] text-amber-800 font-medium truncate flex items-center gap-1 mt-0.5">
                      <span>💬 {recentChat.lastMessageContent}</span>
                    </div>
                  ) : recentChat?.lastMessageContent ? (
                    <div className="text-[11px] text-gray-500 truncate flex items-center gap-1 mt-0.5">
                      <span className="text-gray-400">💬 {recentChat.lastMessageContent}</span>
                    </div>
                  ) : (
                    <div className="text-[11px] text-gray-500 truncate mt-0.5">
                      {posDisplay}
                      {deptDisplay ? ` • ${deptDisplay}` : ""}
                      {!isOnlineUser && ` • ${formatLastSeen(u.lastActive)}`}
                    </div>
                  )}
                </div>

                <div className="flex-shrink-0 flex items-center gap-1.5 pl-1">
                  {unreadCount > 0 ? (
                    <Badge
                      count={unreadCount}
                      style={{
                        backgroundColor: "#ef4444",
                        fontSize: "10px",
                        fontWeight: "bold",
                        boxShadow: "0 0 0 1px #fff",
                      }}
                    />
                  ) : (
                    !isMe && (
                      <Tooltip title="Nhắn tin riêng">
                        <span className="text-gray-400 group-hover:text-emerald-600 text-sm p-1 rounded-full hover:bg-emerald-100/50 transition-colors">
                          <MessageOutlined />
                        </span>
                      </Tooltip>
                    )
                  )}
                  <span
                    className={`inline-block w-2 h-2 rounded-full ${
                      isOnlineUser ? "bg-emerald-500" : "bg-slate-400"
                    }`}
                    title={isOnlineUser ? "Đang hoạt động" : formatLastSeen(u.lastActive)}
                  ></span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-between text-[10px] text-gray-400">
        <span>Bấm vào người dùng để nhắn tin</span>
        <span>Hệ thống số hóa NSG</span>
      </div>
    </div>
  );

  return (
    <>
      <div
        style={{
          position: "fixed",
          right: isMobile ? 12 : 20,
          bottom: isMobile ? 16 : 20,
          zIndex: 9998,
        }}
        className="print:hidden select-none"
      >
        <Popover
          content={popoverContent}
          trigger="click"
          open={open}
          onOpenChange={(newOpen) => {
            // Khi người dùng bấm mở danh sách: thu nhỏ các cửa sổ chat đang mở, nạp danh bạ
            // và tự chuyển sang tab Ngoại tuyến nếu chỉ có tin nhắn chưa đọc từ người đã offline
            if (newOpen) {
              setChatSessions((prev) =>
                prev.map((s) => (!s.isMinimized ? { ...s, isMinimized: true } : s))
              );
              fetchAllContacts(false);
              if (offlineUnreadCount > 0 && onlineUnreadCount === 0) {
                setActiveTab("offline");
              } else {
                setActiveTab("online");
              }
            }
            setOpen(newOpen);
          }}
          placement="topRight"
          arrow={false}
          overlayStyle={{
            maxWidth: "calc(100vw - 16px)",
          }}
          overlayInnerStyle={{
            padding: "12px",
            borderRadius: "14px",
          }}
        >
          <Tooltip title={open ? "" : "Xem danh sách và nhắn tin nội bộ"} placement="left">
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 text-gray-700 shadow-md hover:shadow-lg border rounded-full cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95 group relative ${
                unreadSummary.totalUnread > 0
                  ? "bg-emerald-50 border-emerald-400 ring-2 ring-emerald-300/60"
                  : "bg-white/95 hover:bg-white border-emerald-100 hover:border-emerald-300"
              }`}
              style={{
                boxShadow: "0 2px 10px rgba(0, 0, 0, 0.08)",
              }}
            >
              {/* Glowing pulsing green dot */}
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>

              <TeamOutlined className="text-emerald-600 text-xs group-hover:scale-110 transition-transform" />

              <div className="flex items-baseline gap-1">
                <span className="font-bold text-xs text-gray-800">
                  {displayCount}
                </span>
                <span className="text-[11px] font-medium text-gray-500 group-hover:text-emerald-700">
                  online
                </span>
              </div>

              {/* Thông báo tin nhắn chưa đọc nổi bật */}
              {unreadSummary.totalUnread > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold shadow animate-bounce">
                  {unreadSummary.totalUnread}
                </span>
              )}
            </div>
          </Tooltip>
        </Popover>
      </div>

      {/* Danh sách các cửa sổ chat đang mở (hỗ trợ nhiều người chat cùng lúc) */}
      {(() => {
        let currentRight = isMobile ? 12 : 20; // Cửa sổ đầu tiên xuất hiện ở PHÍA TRÊN nút Online sát phải

        return chatSessions.map((session, index) => {
          const sessionRight = currentRight;
          const boxWidth = session.isMinimized ? 190 : 320;
          const spacing = 12;

          // Cửa sổ đầu tiên (index 0) nằm ngay trên nút Online
          const sessionBottom = index === 0 ? (isMobile ? 62 : 66) : 20;

          // Trên mobile chỉ hiển thị 1 cuộc trò chuyện đang active nhất
          if (isMobile && index > 0) return null;

          // Trên desktop kiểm tra nếu vượt quá mép trái màn hình thì không vẽ thêm
          if (!isMobile && sessionRight + boxWidth > windowWidth - 16) {
            if (index > 0) return null;
          }

          currentRight += boxWidth + spacing;

          return (
            <DirectChatBox
              key={session.partner._id}
              partner={session.partner}
              isMinimized={session.isMinimized}
              onToggleMinimize={() => handleToggleMinimize(session.partner._id)}
              onClose={() => handleCloseChat(session.partner._id)}
              currentUserId={currentUserId}
              rightOffset={sessionRight}
              bottomOffset={sessionBottom}
              unreadCount={unreadSummary.unreadByPartner?.[session.partner._id] || 0}
              getFullAvatarUrl={getFullAvatarUrl}
              getInitials={getInitials}
              getAvatarColor={getAvatarColor}
              onMessageSent={fetchUnreadMessages}
              onMessagesRead={fetchUnreadMessages}
              isOnline={onlineIdSet.has(String(session.partner._id))}
              isMobile={isMobile}
            />
          );
        });
      })()}
    </>
  );
};

export default OnlineUsersWidget;
