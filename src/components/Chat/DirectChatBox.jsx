/* eslint-disable react/prop-types */
import { useState, useEffect, useRef } from "react";
import { Avatar, Input, Button, Spin, Tooltip, message as antMessage } from "antd";
import {
  CloseOutlined,
  SendOutlined,
  MinusOutlined,
} from "@ant-design/icons";
import axiosInstance from "../../api/axiosInstance";
import { playNewMessageSound } from "../../utils/chatNotificationSound";

const DirectChatBox = ({
  partner,
  onClose,
  isMinimized = false,
  onToggleMinimize,
  currentUserId,
  rightOffset = 24,
  bottomOffset = 66,
  unreadCount = 0,
  getFullAvatarUrl,
  getInitials,
  getAvatarColor,
  onMessageSent,
  onMessagesRead,
  isOnline = true,
  isMobile = false,
}) => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);
  const pollTimerRef = useRef(null);
  const knownMessageIdsRef = useRef(new Set());
  const hasLoadedInitialRef = useRef(false);

  const partnerId = partner?._id;

  const scrollToBottom = (smooth = true) => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: smooth ? "smooth" : "auto" });
    }
  };

  const fetchConversation = async (silent = false) => {
    if (!partnerId) return;
    if (!silent) setLoading(true);
    try {
      const res = await axiosInstance.get(`/api/messages/conversation/${partnerId}`);
      if (res.data?.success) {
        const nextList = res.data.data || [];
        if (hasLoadedInitialRef.current && silent) {
          const hasIncomingNewMsg = nextList.some((m) => {
            const msgId = m?._id;
            const senderId = String(m?.sender?._id || m?.sender || "");
            return msgId && !knownMessageIdsRef.current.has(msgId) && senderId !== String(currentUserId || "");
          });
          if (hasIncomingNewMsg) {
            playNewMessageSound();
          }
        }
        knownMessageIdsRef.current = new Set(nextList.map((m) => m._id).filter(Boolean));
        hasLoadedInitialRef.current = true;
        setMessages(nextList);
        if (unreadCount > 0 || (res.data.markedReadCount || 0) > 0) {
          if (onMessagesRead) onMessagesRead();
        }
      }
    } catch (error) {
      if (!silent) {
        console.error("Lỗi tải tin nhắn:", error);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (!partnerId) return;

    fetchConversation(isMinimized);

    // Chỉ polling khi khung chat đang mở rộng và tab đang hiển thị
    if (isMinimized) return;

    pollTimerRef.current = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchConversation(true);
    }, 3000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchConversation(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [partnerId, isMinimized]);

  useEffect(() => {
    if (!isMinimized) {
      scrollToBottom(false);
    }
  }, [messages.length, isMinimized]);

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text || sending) return;

    setSending(true);
    try {
      const res = await axiosInstance.post("/api/messages", {
        recipientId: partnerId,
        content: text,
      });

      if (res.data?.success) {
        setInputText("");
        setMessages((prev) => [...prev, res.data.data]);
        scrollToBottom(true);
        if (onMessageSent) onMessageSent();
      }
    } catch (error) {
      antMessage.error(error.response?.data?.message || "Không thể gửi tin nhắn!");
    } finally {
      setSending(false);
    }
  };

  if (!partner) return null;

  const partnerAvatar = getFullAvatarUrl ? getFullAvatarUrl(partner.avatar) : partner.avatar;
  const partnerInitials = getInitials ? getInitials(partner.name) : "U";
  const partnerBgColor = getAvatarColor ? getAvatarColor(partner.name) : "#10b981";

  const isMobileViewport = isMobile || (typeof window !== "undefined" && window.innerWidth < 640);

  // NẾU ĐANG THU NHỎ (MINIMIZED PILL DOCK)
  if (isMinimized) {
    return (
      <div
        style={
          isMobileViewport
            ? {
                position: "fixed",
                right: 12,
                bottom: bottomOffset || 62, // Đặt ngay trên nút online
                maxWidth: "calc(100vw - 24px)",
                width: 200,
                zIndex: 10001,
              }
            : {
                position: "fixed",
                right: rightOffset,
                bottom: bottomOffset || 66,
                width: 190,
                zIndex: 10000,
              }
        }
        className="bg-white/95 hover:bg-white rounded-xl shadow-lg border border-emerald-200 hover:border-emerald-400 p-2 flex items-center justify-between cursor-pointer transition-all duration-200 hover:scale-105 active:scale-95 select-none print:hidden group"
        onClick={onToggleMinimize}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="relative flex-shrink-0">
            <Avatar
              src={partnerAvatar}
              size={26}
              style={{
                backgroundColor: partnerAvatar ? "#ffffff" : partnerBgColor,
                color: "#ffffff",
                fontSize: "10px",
                fontWeight: "bold",
              }}
            >
              {!partnerAvatar && partnerInitials}
            </Avatar>
            <span
              className={`absolute bottom-0 right-0 w-2 h-2 border border-white rounded-full ${
                isOnline ? "bg-emerald-500" : "bg-slate-400"
              }`}
            ></span>
          </div>

          <div className="min-w-0 flex-1 truncate text-xs font-semibold text-gray-800 group-hover:text-emerald-700">
            {partner.name}
          </div>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0 ml-1" onClick={(e) => e.stopPropagation()}>
          {unreadCount > 0 && (
            <span className="flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-red-500 text-white text-[9px] font-bold shadow animate-bounce">
              {unreadCount}
            </span>
          )}
          <Tooltip title="Đóng">
            <button
              onClick={onClose}
              className="p-1 text-gray-400 hover:text-red-500 rounded-full hover:bg-gray-100 transition-colors"
            >
              <CloseOutlined className="text-[10px]" />
            </button>
          </Tooltip>
        </div>
      </div>
    );
  }

  // NẾU ĐANG MỞ RỘNG (EXPANDED CHAT WINDOW)
  // Cửa sổ xuất hiện ở PHÍA TRÊN số người dùng online (bottom: 66px, right: 24px)
  const windowStyle = isMobileViewport
    ? {
        position: "fixed",
        right: 12,
        bottom: bottomOffset || 62,
        width: "calc(100vw - 24px)",
        maxWidth: 360,
        zIndex: 10001,
      }
    : {
        position: "fixed",
        right: rightOffset,
        bottom: bottomOffset || 66,
        width: 320,
        maxWidth: "calc(100vw - 32px)",
        zIndex: 10000,
      };

  return (
    <div
      style={windowStyle}
      className="bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col transition-all duration-200 select-none print:hidden animate-in fade-in zoom-in-95"
    >
      {/* Header */}
      <div
        className={`text-white px-3 py-2 flex items-center justify-between cursor-pointer shadow-sm ${
          isOnline
            ? "bg-gradient-to-r from-emerald-600 to-teal-600"
            : "bg-gradient-to-r from-slate-600 to-slate-700"
        }`}
      >
        <div
          className="flex items-center gap-2 min-w-0 flex-1"
          onClick={onToggleMinimize}
        >
          <div className="relative flex-shrink-0">
            <Avatar
              src={partnerAvatar}
              size={30}
              style={{
                backgroundColor: partnerAvatar ? "#ffffff" : partnerBgColor,
                color: "#ffffff",
                fontSize: "11px",
                fontWeight: "bold",
              }}
            >
              {!partnerAvatar && partnerInitials}
            </Avatar>
            <span
              className={`absolute bottom-0 right-0 w-2 h-2 border border-white rounded-full ${
                isOnline ? "bg-emerald-300" : "bg-slate-400"
              }`}
            ></span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-xs truncate leading-tight flex items-center gap-1.5">
              <span className="truncate">{partner.name}</span>
              {!isOnline && (
                <span className="text-[9px] font-medium px-1.5 py-0.2 rounded bg-white/15 text-slate-100 flex-shrink-0">
                  Ngoại tuyến
                </span>
              )}
            </div>
            <div className="text-[10px] text-white/80 truncate leading-tight">
              {partner.position || "Cán bộ"}
              {partner.department ? ` • ${partner.department}` : ""}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0 ml-2" onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Thu nhỏ khung chat">
            <button
              onClick={onToggleMinimize}
              className="p-1 hover:bg-white/20 rounded transition-colors text-white/90 hover:text-white"
            >
              <MinusOutlined className="text-xs" />
            </button>
          </Tooltip>
          <Tooltip title="Đóng hội thoại">
            <button
              onClick={onClose}
              className="p-1 hover:bg-white/20 rounded transition-colors text-white/90 hover:text-white"
            >
              <CloseOutlined className="text-xs" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Body: Danh sách tin nhắn */}
      <div className="h-64 sm:h-72 max-h-[50vh] sm:max-h-[380px] overflow-y-auto p-3 bg-gray-50 flex flex-col gap-2">
        {loading && messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-gray-400 gap-1.5 text-xs">
            <Spin size="small" />
            <span>Đang tải tin nhắn...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-gray-400 text-xs text-center px-4">
            <span className="text-2xl mb-1">💬</span>
            <span>Bắt đầu cuộc trò chuyện với</span>
            <span className="font-semibold text-gray-700 mt-0.5">{partner.name}</span>
            <span className="text-[10px] text-gray-400 mt-1">Tin nhắn riêng nội bộ bảo mật</span>
          </div>
        ) : (
          messages.map((m) => {
            const senderId = m.sender?._id || m.sender;
            const isMine = currentUserId && String(senderId) === String(currentUserId);
            const timeStr = m.createdAt
              ? new Date(m.createdAt).toLocaleTimeString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "";

            return (
              <div
                key={m._id}
                className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-xs shadow-sm break-words ${
                    isMine
                      ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-br-none"
                      : "bg-white text-gray-800 border border-gray-100 rounded-bl-none"
                  }`}
                >
                  {m.content}
                </div>
                <div className="flex items-center gap-1 mt-0.5 px-1 text-[9px] text-gray-400">
                  <span>{timeStr}</span>
                  {isMine && (
                    <span>
                      {m.isRead ? (
                        <span className="text-emerald-600 font-medium">Đã xem</span>
                      ) : (
                        <span>Đã gửi</span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Footer: Ô nhập tin nhắn */}
      <div className="p-2 bg-white border-t border-gray-100 flex items-center gap-1.5">
        <Input.TextArea
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Nhập tin nhắn... (Enter để gửi)"
          autoSize={{ minRows: 1, maxRows: 3 }}
          className="text-xs rounded-lg resize-none"
          autoFocus
        />
        <Button
          type="primary"
          icon={<SendOutlined />}
          onClick={handleSend}
          loading={sending}
          disabled={!inputText.trim()}
          className="bg-emerald-600 hover:bg-emerald-500 border-none flex-shrink-0 flex items-center justify-center"
          size="middle"
        />
      </div>
    </div>
  );
};

export default DirectChatBox;
