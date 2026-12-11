import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Tabs,
  Button,
  Tag,
  Modal,
  Form,
  Input,
  DatePicker,
  TimePicker,
  Select,
  AutoComplete,
  Space,
  Badge,
  Card,
  Popconfirm,
  message,
  Tooltip,
  Empty,
  Spin,
  Alert,
  Row,
  Col,
  Pagination,
  Radio,
  Segmented,
  Dropdown,
} from 'antd';
import {
  CalendarOutlined,
  EyeOutlined,
  PlusOutlined,
  CheckOutlined,
  CloseOutlined,
  EditOutlined,
  DeleteOutlined,
  PrinterOutlined,
  ReloadOutlined,
  SearchOutlined,
  ClockCircleOutlined,
  EnvironmentOutlined,
  TeamOutlined,
  InfoCircleOutlined,
  UserOutlined,
  HistoryOutlined,
  CheckCircleOutlined,
  ClockCircleTwoTone,
  FileExcelOutlined,
  FilePdfOutlined,
  LeftOutlined,
  RightOutlined,
  DownloadOutlined,
  UploadOutlined,
  FileDoneOutlined,
  LinkOutlined,
  CopyOutlined,
  SyncOutlined,
  DownOutlined,
} from '@ant-design/icons';
import RecurringWorkSchedulesModal from '../../components/RecurringWorkSchedulesModal';
import ExcelJS from 'exceljs';
import QRCode from 'qrcode';
import dayjs from 'dayjs';
import 'dayjs/locale/vi';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import { useSearchParams } from 'react-router-dom';
import Cookies from 'js-cookie';
import { jwtDecode } from 'jwt-decode';
import { useNotificationContext } from '../../context/NotificationContext';
import {
  getWorkSchedules,
  getPendingWorkScheduleCount,
  createWorkSchedule,
  updateWorkSchedule,
  deleteWorkSchedule,
  approveWorkSchedule,
  rejectWorkSchedule,
  getBghUsers,
  importWorkSchedules,
} from '../../api/workScheduleApi';
import { isBghUser } from '../../utils/userClassification';


dayjs.extend(customParseFormat);
dayjs.locale('vi');

const { TextArea } = Input;
const { Option } = Select;

const LOCATION_SUGGESTIONS = [
  'Phòng HĐTT',
  'Hội trường A',
  'Hội trường',
  'Hội trường C',
  'Phòng họp trực tuyến',
  'Cơ sở 1',
  'Cơ sở 2',
  'Phòng họp Ban Giám Hiệu',
  'Phòng Truyền thống',
];

// Hàm nhận diện URL trong văn bản và biến thành liên kết có thể nhấp chuột
const renderTextWithLinks = (text, className = '') => {
  if (!text) return null;
  // Regex bắt link http://, https://, ftp:// hoặc domain như www., domain.ext/...
  const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s]*)?)/gi;
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = urlRegex.exec(text)) !== null) {
    const matchedUrl = match[0];
    const startIndex = match.index;

    // Chuỗi text trước url
    if (startIndex > lastIndex) {
      parts.push(text.substring(lastIndex, startIndex));
    }

    // Xử lý link href chuẩn
    let href = matchedUrl;
    if (!href.startsWith('http://') && !href.startsWith('https://')) {
      href = `https://${href}`;
    }

    parts.push(
      <a
        key={startIndex}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="text-blue-600 hover:text-blue-800 underline break-all font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
      >
        <LinkOutlined className="text-xs shrink-0" />
        <span>{matchedUrl}</span>
      </a>
    );

    lastIndex = startIndex + matchedUrl.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }

  return <span className={className}>{parts}</span>;
};

const WorkSchedulePage = () => {
  // Token & current user
  const token = Cookies.get('accessToken');
  const decodedToken = useMemo(() => {
    if (!token) return null;
    try {
      return jwtDecode(token);
    } catch (e) {
      return null;
    }
  }, [token]);

  const currentUserId = decodedToken?.userId || decodedToken?._id || decodedToken?.id || Cookies.get('userId');
  const userTokenRole = decodedToken?.role || Cookies.get('role');
  const { refetchNotificationCounts, userNotifications, markNotificationAsRead } = useNotificationContext();

  // State
  const [activeTab, setActiveTab] = useState('upcoming'); // 'upcoming', 'past', 'pending', 'my_registered'
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const loadReqIdRef = useRef(0);
  const [userRoleInfo, setUserRoleInfo] = useState({});
  const [pendingCount, setPendingCount] = useState(0);
  const [bghUsers, setBghUsers] = useState([]);

  // Phân quyền derived từ userRoleInfo & token
  const isManagerUser = Boolean(userRoleInfo?.isManager || userTokenRole === 'manager');
  const isAdminUser = Boolean(userRoleInfo?.isAdmin || userTokenRole === 'admin');
  const isGvCvUser = Boolean(userRoleInfo?.isGvCv);
  const hideMyRegisteredTab = isManagerUser || isGvCvUser;

  // Tự động đánh dấu đã đọc các thông báo trạng thái lịch công tác khi người dùng vào trang Lịch công tác
  useEffect(() => {
    if (userNotifications && userNotifications.length > 0) {
      const scheduleNotifs = userNotifications.filter(
        (n) =>
          !n.isRead &&
          (n.link?.includes('work-schedule') ||
            n.title?.toLowerCase().includes('lịch') ||
            n.message?.toLowerCase().includes('lịch công tác'))
      );
      if (scheduleNotifs.length > 0) {
        scheduleNotifs.forEach((n) => {
          markNotificationAsRead(n._id);
        });
      }
    }
  }, [userNotifications, markNotificationAsRead]);


  // Search & Filter
  const [keyword, setKeyword] = useState('');
  const [dateRange, setDateRange] = useState(null);
  const [approvalStatusFilter, setApprovalStatusFilter] = useState('ALL');

  // Phân trang
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal Create / Edit
  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();

  // Modal Reject Reason
  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [rejectTargetId, setRejectTargetId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  // Modal In & Xuất Lịch Công Tác
  const [printModalVisible, setPrintModalVisible] = useState(false);
  const [printRangeType, setPrintRangeType] = useState('week'); // 'week' | 'today'
  const [printLayoutType, setPrintLayoutType] = useState('vertical'); // 'vertical' (Kiểu dọc) | 'classic' (Kiểu cổ điển)
  const [selectedPrintDate, setSelectedPrintDate] = useState(dayjs());
  const [printSchedules, setPrintSchedules] = useState([]);
  const [printLoading, setPrintLoading] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [printQrCodeUrl, setPrintQrCodeUrl] = useState('');
  const [printPublicUrl, setPrintPublicUrl] = useState('');

  // Modal Chi Tiết Lịch Công Tác
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [detailItem, setDetailItem] = useState(null);

  // Modal Import Lịch Công Tác
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);

  // Modal Mẫu Lịch Công Tác Lặp Lại Định Kỳ (Admin, Manager, Hiệu trưởng, Q.Hiệu trưởng)
  const [recurringModalVisible, setRecurringModalVisible] = useState(false);

  const handleOpenDetail = (item) => {
    setDetailItem(item);
    setDetailModalVisible(true);
  };


  // Fetch BGH Users for dropdown
  useEffect(() => {
    const fetchBgh = async () => {
      try {
        const res = await getBghUsers();
        if (res && res.success) {
          setBghUsers(res.data || []);
        }
      } catch (e) {
        console.warn('Lỗi lấy danh sách BGH:', e);
      }
    };
    fetchBgh();
  }, []);

  // Load Data (song song fetch lịch + pending-count và chống ghi đè kết quả cũ khi chuyển tab nhanh)
  const loadData = async (overrideStatus = null, overrideFilters = null) => {
    const reqId = ++loadReqIdRef.current;
    try {
      setLoading(true);
      setFetchError(null);

      const effectiveKeyword = overrideFilters?.keyword !== undefined ? overrideFilters.keyword : keyword;
      const effectiveDateRange = overrideFilters?.dateRange !== undefined ? overrideFilters.dateRange : dateRange;

      const params = { tab: activeTab };
      if (effectiveKeyword && effectiveKeyword.trim()) params.keyword = effectiveKeyword.trim();
      if (effectiveDateRange && effectiveDateRange[0] && effectiveDateRange[1]) {
        params.startDate = effectiveDateRange[0].format('YYYY-MM-DD');
        params.endDate = effectiveDateRange[1].format('YYYY-MM-DD');
      }
      if (activeTab === 'pending') {
        const validOverride = typeof overrideStatus === 'string' ? overrideStatus : null;
        if (isAdminUser) {
          const statusToUse = validOverride !== null ? validOverride : approvalStatusFilter;
          params.status = statusToUse || 'ALL';
        } else {
          params.status = 'PENDING';
        }
      } else if (activeTab === 'my_registered') {
        const validOverride = typeof overrideStatus === 'string' ? overrideStatus : null;
        const statusToUse = validOverride !== null ? validOverride : approvalStatusFilter;
        if (statusToUse && statusToUse !== 'ALL') {
          params.status = statusToUse;
        } else {
          params.status = 'ALL';
        }
      }

      const [res] = await Promise.all([
        getWorkSchedules(params),
        loadPendingCount(),
      ]);
      if (reqId !== loadReqIdRef.current) return;

      if (res && res.success) {
        setSchedules(res.data || []);
        if (res.userRoleInfo) {
          setUserRoleInfo(res.userRoleInfo);
        }
      }
    } catch (error) {
      if (reqId !== loadReqIdRef.current) return;
      const status = error.response?.status;
      if (status === 404) {
        setFetchError({
          type: 'warning',
          title: 'Máy chủ Backend đang trong quá trình cập nhật',
          description: "Tính năng Lịch công tác trên hệ thống máy chủ (API /api/work-schedules) đang được cập nhật. Vui lòng bấm 'Thử lại' sau ít phút.",
        });
      } else if (status === 429) {
        setFetchError({
          type: 'warning',
          title: 'Hệ thống đang có nhiều lượt truy cập cùng lúc',
          description: "Yêu cầu tải lịch công tác tạm thời vượt giới hạn truy cập (HTTP 429). Vui lòng đợi vài giây rồi bấm 'Thử lại'.",
        });
      } else if (!error.response) {
        setFetchError({
          type: 'error',
          title: 'Không thể kết nối tới máy chủ',
          description: "Kết nối mạng hoặc phản hồi từ máy chủ bị gián đoạn. Vui lòng bấm 'Thử lại' để tải lại dữ liệu lịch công tác.",
        });
      } else {
        setFetchError({
          type: 'error',
          title: `Không thể tải dữ liệu lịch công tác (HTTP ${status})`,
          description: error.response?.data?.message || "Đã xảy ra lỗi khi tải danh sách lịch công tác. Vui lòng bấm 'Thử lại'.",
        });
      }
    } finally {
      if (reqId === loadReqIdRef.current) {
        setLoading(false);
      }
    }
  };

  const handleStatusFilterChange = (val) => {
    setApprovalStatusFilter(val);
    setCurrentPage(1);
    loadData(val);
  };

  const loadPendingCount = async () => {
    try {
      const res = await getPendingWorkScheduleCount();
      if (res && res.success) {
        setPendingCount(res.data?.count || 0);
      }
    } catch (err) {
      // ignore
    }
  };

  const [searchParams] = useSearchParams();

  // Handle URL query params: tab=pending, tab=my_registered, action=create
  useEffect(() => {
    const tab = searchParams.get('tab');

    if (tab && ['upcoming', 'past', 'pending', 'my_registered'].includes(tab)) {
      if (tab === 'my_registered' && hideMyRegisteredTab) {
        setActiveTab('upcoming');
      } else if (tab === 'pending' && userRoleInfo?.canApprove === false) {
        setActiveTab('upcoming');
      } else {
        setActiveTab(tab);
      }
    } else if (!tab && activeTab === 'my_registered' && hideMyRegisteredTab) {
      setActiveTab('upcoming');
    } else if (!tab && activeTab === 'pending' && userRoleInfo?.canApprove === false) {
      setActiveTab('upcoming');
    }
    const action = searchParams.get('action');
    if (action === 'create') {
      setTimeout(() => {
        handleOpenCreate();
      }, 150);
    }
  }, [searchParams, hideMyRegisteredTab, userRoleInfo?.canApprove]);


  useEffect(() => {
    setCurrentPage(1);
    loadData();
  }, [activeTab]);

  const handleSearch = () => {
    setCurrentPage(1);
    loadData();
  };

  const handleResetFilters = () => {
    setKeyword('');
    setDateRange(null);
    setCurrentPage(1);
    loadData(null, { keyword: '', dateRange: null });
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingItem(null);
    form.resetFields();
    // Ưu tiên chọn Hiệu trưởng làm người duyệt mặc định nếu có; nếu không có ai là Hiệu trưởng thì chọn Quyền Hiệu trưởng
    const htUser = filteredBghUsers.find(
      (u) => {
        const pName = (u.position?.positionName || '').toLowerCase();
        const pCode = (u.position?.positionCode || u.position?.code || u.position?.abbreviation || '').toUpperCase();
        return (pCode === 'HT' || pName.includes('hiệu trưởng')) && !pName.includes('phó') && !pName.includes('quyền');
      }
    );
    const qhtUser = filteredBghUsers.find(
      (u) => {
        const pName = (u.position?.positionName || '').toLowerCase();
        const pCode = (u.position?.positionCode || u.position?.code || u.position?.abbreviation || '').toUpperCase();
        return pCode === 'QHT' || pName.includes('quyền hiệu trưởng');
      }
    );
    const defaultApproverUser = htUser || qhtUser || (filteredBghUsers.length > 0 ? filteredBghUsers[0] : null);

    form.setFieldsValue({
      startDate: dayjs(),
      endDate: dayjs(),
      startTime: dayjs('08:00', 'HH:mm'),
      endTime: dayjs('10:30', 'HH:mm'),
      targetApprover: defaultApproverUser ? defaultApproverUser._id : undefined,
    });
    setModalVisible(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (item) => {
    setEditingItem(item);
    form.setFieldsValue({
      startDate: dayjs(item.startDate),
      endDate: item.endDate ? dayjs(item.endDate) : dayjs(item.startDate),
      startTime: item.startTime ? dayjs(item.startTime, 'HH:mm') : null,
      endTime: item.endTime ? dayjs(item.endTime, 'HH:mm') : null,
      content: item.content,
      participants: item.participants,
      location: item.location,
      notes: item.notes,
      host: item.host,
      targetApprover: item.targetApprover?._id || item.targetApprover,
    });
    setModalVisible(true);
  };

  // Save Modal
  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const payload = {
        startDate: values.startDate.format('YYYY-MM-DD'),
        endDate: values.endDate ? values.endDate.format('YYYY-MM-DD') : values.startDate.format('YYYY-MM-DD'),
        startTime: values.startTime ? values.startTime.format('HH:mm') : '',
        endTime: values.endTime ? values.endTime.format('HH:mm') : '',
        content: values.content,
        participants: values.participants || '',
        location: values.location || '',
        notes: values.notes || '',
        host: values.host || '',
        targetApprover: values.targetApprover || null,
      };

      if (editingItem) {
        await updateWorkSchedule(editingItem._id, payload);
        message.success('Cập nhật lịch công tác thành công.');
      } else {
        const res = await createWorkSchedule(payload);
        message.success(res.message || 'Thêm lịch công tác thành công.');
      }

      setModalVisible(false);
      loadData();
      if (typeof refetchNotificationCounts === 'function') {
        refetchNotificationCounts();
      }
    } catch (error) {
      if (error?.response?.data?.message) {
        message.error(error.response.data.message);
      } else if (error?.errorFields) {
        message.warning('Vui lòng kiểm tra lại các trường bắt buộc.');
      } else {
        message.error('Có lỗi xảy ra khi lưu lịch công tác.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Delete
  const handleDelete = async (id) => {
    try {
      await deleteWorkSchedule(id);
      message.success('Đã xóa lịch công tác.');
      loadData();
      if (typeof refetchNotificationCounts === 'function') {
        refetchNotificationCounts();
      }
    } catch (error) {
      message.error(error?.response?.data?.message || 'Không thể xóa lịch công tác.');
    }
  };

  // Approve
  const handleApprove = async (id) => {
    try {
      await approveWorkSchedule(id);
      message.success('Đã phê duyệt lịch công tác.');
      loadData();
      if (typeof refetchNotificationCounts === 'function') {
        refetchNotificationCounts();
      }
    } catch (error) {
      message.error(error?.response?.data?.message || 'Không thể phê duyệt lịch.');
    }
  };

  // Reject
  const handleOpenReject = (id) => {
    setRejectTargetId(id);
    setRejectReason('');
    setRejectModalVisible(true);
  };

  const handleConfirmReject = async () => {
    if (!rejectReason.trim()) {
      message.warning('Vui lòng nhập lý do từ chối.');
      return;
    }
    try {
      setRejectSubmitting(true);
      await rejectWorkSchedule(rejectTargetId, rejectReason.trim());
      message.success('Đã từ chối lịch công tác.');
      setRejectModalVisible(false);
      loadData();
      if (typeof refetchNotificationCounts === 'function') {
        refetchNotificationCounts();
      }
    } catch (error) {
      message.error(error?.response?.data?.message || 'Lỗi khi từ chối lịch.');
    } finally {
      setRejectSubmitting(false);
    }
  };

  // Nhóm lịch công tác theo ngày
  const groupedSchedules = useMemo(() => {
    const groups = {};
    const todayStr = dayjs().format('YYYY-MM-DD');

    schedules.forEach((item) => {
      const dStr = dayjs(item.startDate).format('YYYY-MM-DD');
      if (!groups[dStr]) {
        groups[dStr] = {
          dateStr: dStr,
          isToday: dStr === todayStr,
          items: [],
        };
      }
      groups[dStr].items.push(item);
    });

    // Sắp xếp các ngày
    const groupList = Object.values(groups);
    if (activeTab === 'upcoming') {
      // Yêu cầu: "lịch ngày hiện tại nằm lên trên cùng và những ngày tiếp theo"
      groupList.sort((a, b) => {
        if (a.isToday) return -1;
        if (b.isToday) return 1;
        return a.dateStr.localeCompare(b.dateStr);
      });
    } else if (activeTab === 'past' || activeTab === 'pending' || activeTab === 'my_registered') {
      // Ngày đã qua hoặc Chờ duyệt / Đã đăng ký: giảm dần (ngày mới nhất trước, ngày cũ nhất về sau)
      groupList.sort((a, b) => b.dateStr.localeCompare(a.dateStr));
    } else {
      groupList.sort((a, b) => b.dateStr.localeCompare(a.dateStr));
    }

    // Sắp xếp các sự kiện trong mỗi ngày theo thứ tự từ sớm nhất đến trễ nhất (từ sáng đến chiều)
    groupList.forEach((g) => {
      g.items.sort((a, b) => {
        const timeA = a.startTime || '';
        const timeB = b.startTime || '';
        if (timeA && timeB) {
          return timeA.localeCompare(timeB);
        }
        if (!timeA && timeB) return 1;
        if (timeA && !timeB) return -1;
        return 0;
      });
    });

    return groupList;
  }, [schedules, activeTab]);

  // Phân trang danh sách nhóm ngày
  const paginatedGroups = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return groupedSchedules.slice(startIndex, startIndex + pageSize);
  }, [groupedSchedules, currentPage, pageSize]);

  const canDirectAdd = userRoleInfo?.canDirectAdd;
  const canRegister = userRoleInfo?.canRegister;
  const canApprove = userRoleInfo?.canApprove;
  const isCapTruong = userRoleInfo?.isCapTruong;
  const isCapPho = userRoleInfo?.isCapPho;
  // Quyền chỉnh sửa/xóa đối với Lịch hiện tại & Sắp tới (lịch đã duyệt):
  // Chỉ có admin, manager và Hiệu trưởng, Quyền Hiệu trưởng mới được sửa/xóa; các BGH khác (PHT) không được sửa/xóa
  const canEditApproved = Boolean(
    userRoleInfo?.canEditApproved ||
    userRoleInfo?.isAdmin ||
    userRoleInfo?.isManager ||
    userRoleInfo?.isHieuTruong ||
    userTokenRole === 'admin' ||
    userTokenRole === 'manager'
  );

  // Lọc nghiêm ngặt chỉ lấy Ban Giám Hiệu (loại trừ chính mình để không tự chọn mình duyệt)
  const filteredBghUsers = useMemo(() => {
    const list = (bghUsers || []).filter(isBghUser);
    const result = list.length > 0 ? list : bghUsers;
    return result.filter(
      (u) =>
        u._id?.toString() !== currentUserId?.toString() &&
        u.id?.toString() !== currentUserId?.toString()
    );
  }, [bghUsers, currentUserId]);

  // Cột Đăng ký / Duyệt chỉ hiển thị ở tab "Chờ xét duyệt" và "Lịch tôi đã đăng ký"
  const showApprovalCol = activeTab === 'pending' || activeTab === 'my_registered';

  // --- LOGIC IN & XUẤT LỊCH CÔNG TÁC ---
  // Tính thứ 2 và chủ nhật chuẩn xác của tuần
  const getMondayAndSunday = (date) => {
    const d = dayjs(date || new Date());
    const day = d.day(); // 0: Chủ Nhật, 1: Thứ Hai, ..., 6: Thứ Bảy
    const monday = day === 0 ? d.subtract(6, 'day').startOf('day') : d.subtract(day - 1, 'day').startOf('day');
    const sunday = monday.add(6, 'day').endOf('day');
    return { monday, sunday };
  };

  // Tải dữ liệu lịch phê duyệt theo phạm vi In / Xuất
  useEffect(() => {
    if (!printModalVisible) return;

    const fetchPrintData = async () => {
      try {
        setPrintLoading(true);
        let start, end;
        if (printRangeType === 'today') {
          start = selectedPrintDate.format('YYYY-MM-DD');
          end = selectedPrintDate.format('YYYY-MM-DD');
        } else {
          const { monday, sunday } = getMondayAndSunday(selectedPrintDate);
          start = monday.format('YYYY-MM-DD');
          end = sunday.format('YYYY-MM-DD');
        }

        const res = await getWorkSchedules({
          startDate: start,
          endDate: end,
          status: 'APPROVED',
        });

        if (res && res.success) {
          setPrintSchedules(res.data || []);
        } else {
          setPrintSchedules([]);
        }
      } catch (err) {
        console.error('Lỗi lấy dữ liệu in lịch:', err);
        message.error('Không thể tải lịch công tác cho phạm vi đã chọn.');
      } finally {
        setPrintLoading(false);
      }
    };

    fetchPrintData();
  }, [printModalVisible, printRangeType, selectedPrintDate]);

  // Tạo mã QR link công khai để quét xem lịch tuần không cần đăng nhập
  useEffect(() => {
    if (!printModalVisible) return;
    const { monday } = getMondayAndSunday(selectedPrintDate);
    const dateStr = monday.format('YYYY-MM-DD');
    const publicUrl = `${window.location.origin}/public/work-schedule?date=${dateStr}&layout=${printLayoutType}`;
    setPrintPublicUrl(publicUrl);
    
    QRCode.toDataURL(publicUrl, { width: 80, margin: 1 })
      .then((url) => setPrintQrCodeUrl(url))
      .catch((err) => console.warn('Lỗi tạo QR lịch:', err));
  }, [printModalVisible, selectedPrintDate, printLayoutType]);

  // Sao chép liên kết xem lịch công tác (link mã QR)
  const handleCopyQrLink = () => {
    if (!printPublicUrl) return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(printPublicUrl)
        .then(() => {
          message.success('Đã sao chép liên kết xem lịch công tác vào bộ nhớ tạm!');
        })
        .catch(() => {
          fallbackCopyText(printPublicUrl);
        });
    } else {
      fallbackCopyText(printPublicUrl);
    }
  };

  const fallbackCopyText = (text) => {
    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.left = '-9999px';
      textArea.style.top = '-9999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      if (successful) {
        message.success('Đã sao chép liên kết xem lịch công tác vào bộ nhớ tạm!');
      } else {
        message.warning('Không thể sao chép liên kết, vui lòng sao chép thủ công.');
      }
    } catch (err) {
      message.error('Lỗi khi sao chép liên kết.');
    }
  };

  // Phân nhóm lịch in theo ngày (Đảm bảo khi chọn xem theo tuần thì luôn có đủ 7 ngày từ Thứ 2 đến CN)
  const groupedPrintSchedules = useMemo(() => {
    const todayStr = dayjs().format('YYYY-MM-DD');

    if (printRangeType === 'week') {
      const { monday } = getMondayAndSunday(selectedPrintDate);
      const list = [];
      for (let i = 0; i < 7; i++) {
        const d = monday.add(i, 'day');
        const dStr = d.format('YYYY-MM-DD');
        const items = printSchedules.filter((item) => {
          const itemStart = dayjs(item.startDate).format('YYYY-MM-DD');
          const itemEnd = item.endDate ? dayjs(item.endDate).format('YYYY-MM-DD') : itemStart;
          return dStr >= itemStart && dStr <= itemEnd;
        });

        items.sort((a, b) => {
          const timeA = a.startTime || '';
          const timeB = b.startTime || '';
          return timeA.localeCompare(timeB);
        });

        list.push({
          dateStr: dStr,
          isToday: dStr === todayStr,
          items,
        });
      }
      return list;
    }

    // Phạm vi hôm nay (today)
    const groups = {};
    printSchedules.forEach((item) => {
      const dStr = dayjs(item.startDate).format('YYYY-MM-DD');
      if (!groups[dStr]) {
        groups[dStr] = {
          dateStr: dStr,
          isToday: dStr === todayStr,
          items: [],
        };
      }
      groups[dStr].items.push(item);
    });

    const list = Object.values(groups);
    list.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
    list.forEach((g) => {
      g.items.sort((a, b) => {
        const timeA = a.startTime || '';
        const timeB = b.startTime || '';
        return timeA.localeCompare(timeB);
      });
    });
    return list;
  }, [printSchedules, printRangeType, selectedPrintDate]);

  // Danh sách 7 ngày trong tuần cho mẫu in Cổ điển (Thứ 2 -> Chủ Nhật)
  const classicWeekDays = useMemo(() => {
    const { monday } = getMondayAndSunday(selectedPrintDate);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = monday.add(i, 'day');
      const dStr = d.format('YYYY-MM-DD');
      const items = printSchedules.filter((item) => {
        const itemStart = dayjs(item.startDate).format('YYYY-MM-DD');
        const itemEnd = item.endDate ? dayjs(item.endDate).format('YYYY-MM-DD') : itemStart;
        return dStr >= itemStart && dStr <= itemEnd;
      });
      // Sắp xếp theo giờ bắt đầu
      items.sort((a, b) => {
        const timeA = a.startTime || '';
        const timeB = b.startTime || '';
        return timeA.localeCompare(timeB);
      });
      const dayLabel = i === 6 ? 'Chủ Nhật' : `Thứ ${i + 2}`;
      const headerLabel = `${dayLabel}, ngày ${d.format('DD/MM/YYYY')}`;
      days.push({
        date: d,
        dateStr: dStr,
        dayOfWeek: d.day(), // 1: Mon, ..., 6: Sat, 0: Sun
        dayLabel,
        headerLabel,
        items,
      });
    }
    return days;
  }, [selectedPrintDate, printSchedules]);

  // Tiêu đề và tên file xuất
  const printTitleInfo = useMemo(() => {
    if (printRangeType === 'today') {
      const d = selectedPrintDate;
      const dayName = d.format('dddd');
      const capDayName = dayName.charAt(0).toUpperCase() + dayName.slice(1);
      return {
        subTitle: `${capDayName}, ngày ${d.format('DD/MM/YYYY')}`,
        fileName: `Lich_Cong_Tac_Ngay_${d.format('DD_MM_YYYY')}`,
      };
    } else {
      const { monday, sunday } = getMondayAndSunday(selectedPrintDate);
      return {
        subTitle: `Tuần từ Thứ Hai (${monday.format('DD/MM/YYYY')}) đến Chủ Nhật (${sunday.format('DD/MM/YYYY')})`,
        fileName: `Lich_Cong_Tac_Tuan_${monday.format('DD_MM_YYYY')}_den_${sunday.format('DD_MM_YYYY')}`,
      };
    }
  }, [printRangeType, selectedPrintDate]);

  // In ngay qua iframe độc lập
  const handlePrint = async (isExportPdf = false, targetLayout = printLayoutType) => {
    if (targetLayout !== printLayoutType) {
      setPrintLayoutType(targetLayout);
      // Chờ React cập nhật DOM cho layout mới
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    const printElementId = targetLayout === 'classic' ? 'work-schedule-classic-print-content' : 'work-schedule-print-content';
    const printElement = document.getElementById(printElementId);
    if (!printElement) return;

    let iframe = document.getElementById('work-schedule-print-iframe');
    if (iframe) {
      document.body.removeChild(iframe);
    }
    iframe = document.createElement('iframe');
    iframe.id = 'work-schedule-print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const contentHtml = printElement.innerHTML;
    const iframeDoc = iframe.contentWindow.document;
    const isClassic = targetLayout === 'classic';

    iframeDoc.open();
    iframeDoc.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>${printTitleInfo.fileName}${isClassic ? '_CoDien' : ''}</title>
        <style>
          @page {
            size: ${isClassic ? 'A4 portrait' : 'A4 landscape'};
            margin: ${isClassic ? '5mm 5mm 5mm 5mm' : '8mm 8mm 8mm 8mm'};
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            font-family: Arial, "Helvetica Neue", Helvetica, "Segoe UI", sans-serif;
            font-size: ${isClassic ? '11px' : '11.5px'};
            line-height: ${isClassic ? '1.25' : '1.35'};
            color: #000;
            margin: 0 auto;
            padding: 0;
            max-width: ${isClassic ? '750px' : '1060px'};
            background: #fff;
          }
          .text-center { text-align: center; }
          .text-left { text-align: left; }
          .text-right { text-align: right; }
          .font-bold { font-weight: bold; }
          .font-semibold { font-weight: 600; }
          .italic { font-style: italic; }
          .uppercase { text-transform: uppercase; }
          table {
            width: 100%;
            border-collapse: collapse !important;
            font-size: ${isClassic ? '10.5px' : '11px'};
            page-break-inside: auto;
            border: 1px solid #000 !important;
          }
          thead {
            display: table-header-group !important;
          }
          tr {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          th, td {
            border: 1px solid #000 !important;
          }
          th {
            background-color: #003366 !important;
            color: #ffffff !important;
            font-weight: bold !important;
            text-align: center !important;
            padding: 6px 8px !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          td {
            vertical-align: top !important;
            padding: 5px 7px !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          /* Style chuyên biệt chuẩn Outlook Weekly Style */
          .classic-grid-table {
            width: 100% !important;
            border-collapse: collapse !important;
            border: 2px solid #000 !important;
            table-layout: fixed !important;
          }
          .classic-grid-table td {
            border: 1.5px solid #000 !important;
            padding: 6px 8px !important;
            vertical-align: top !important;
          }
          .classic-day-header {
            font-family: Arial, "Helvetica Neue", Helvetica, sans-serif !important;
            font-size: 13px !important;
            font-weight: bold !important;
            color: #000 !important;
            padding-bottom: 6px !important;
            border-bottom: 1.5px solid #000 !important;
            margin-bottom: 6px !important;
            line-height: 1.4 !important;
            display: block !important;
          }
          .avoid-break {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .classic-event-item {
            margin-bottom: 5px !important;
            padding: 4px 6px !important;
            background: #fafafa !important;
            border: 1px solid #e2e8f0 !important;
            border-radius: 4px !important;
            font-size: 12px !important;
            line-height: 1.4 !important;
          }
          /* Định dạng chân trang in ấn: QR và Ký tên ngang bằng hàng trên */
          .flex { display: flex !important; }
          .justify-between { justify-content: space-between !important; }
          .items-start { align-items: flex-start !important; }
          .items-center { align-items: center !important; }
          .items-end { align-items: flex-end !important; }
          .gap-2 { gap: 8px !important; }
          .w-10 { width: 40px !important; }
          .h-10 { height: 40px !important; }
          .w-11 { width: 42px !important; }
          .h-11 { height: 42px !important; }
          .w-64 { width: 260px !important; }
          .shrink-0 { flex-shrink: 0 !important; }
          .object-contain { object-fit: contain !important; }
          .rounded { border-radius: 4px !important; }
          .bg-slate-50 { background-color: #f8fafc !important; }
          .border-slate-300 { border-color: #cbd5e1 !important; }
          .text-slate-700 { color: #334155 !important; }
          .text-slate-900 { color: #0f172a !important; }
          .text-gray-500 { color: #64748b !important; }
          .text-gray-400 { color: #94a3b8 !important; }
          .text-gray-600 { color: #475569 !important; }
          .text-xs { font-size: 11px !important; }
          .text-\\[10px\\] { font-size: 9.5px !important; }
          .leading-tight { line-height: 1.25 !important; }
        </style>
      </head>
      <body>
        ${contentHtml}
      </body>
      </html>
    `);
    iframeDoc.close();

    if (isExportPdf) {
      message.info({
        content: 'Tại hộp thoại in, vui lòng chọn Máy in là "Lưu dưới dạng PDF" (Save as PDF) để lưu file PDF sắc nét.',
        duration: 6,
        key: 'pdf_tip',
      });
    }

    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    }, 500);
  };

  // Xuất file PDF (tự động tải file PDF hoặc mở hộp thoại in)
  const handleExportPdf = async (targetLayout = printLayoutType) => {
    if (printSchedules.length === 0) {
      message.warning('Không có lịch công tác nào để xuất file PDF.');
      return;
    }

    try {
      setExportingPdf(true);
      if (targetLayout !== printLayoutType) {
        setPrintLayoutType(targetLayout);
      }

      await new Promise((resolve) => setTimeout(resolve, 250));

      const isClassic = targetLayout === 'classic';
      const printElementId = isClassic ? 'work-schedule-classic-print-content' : 'work-schedule-print-content';
      const printElement = document.getElementById(printElementId);
      if (!printElement) {
        handlePrint(true, targetLayout);
        return;
      }

      message.loading({ content: 'Đang tạo file PDF chất lượng cao (300 DPI)...', key: 'pdf_export' });

      const html2pdfModule = await import('html2pdf.js');
      const html2pdf = html2pdfModule.default || html2pdfModule;

      // Đo kích thước thực tế của bảng để tạo khổ PDF vừa khít 1 trang liên tục (không bị cắt/phân trang)
      const elementWidth = printElement.offsetWidth || printElement.scrollWidth || (isClassic ? 750 : 1060);
      const elementHeight = printElement.offsetHeight || printElement.scrollHeight || 1000;
      const margin = isClassic ? 5 : 6;
      const targetWidthMm = isClassic ? 210 : 297;
      const contentWidthMm = targetWidthMm - (margin * 2);
      const scaleRatio = contentWidthMm / elementWidth;
      const contentHeightMm = Math.ceil(elementHeight * scaleRatio);
      // Chiều cao tự động co giãn theo nội dung, thêm lề và đệm an toàn để bảng không bị tràn
      const targetHeightMm = Math.max(contentHeightMm + (margin * 2) + 6, isClassic ? 297 : 210);

      const opt = {
        margin: [margin, margin, margin, margin],
        filename: `${printTitleInfo.fileName}${isClassic ? '_CoDien' : ''}.pdf`,
        image: { type: 'jpeg', quality: 1.0 },
        enableLinks: true,
        html2canvas: {
          scale: 3.0,
          dpi: 300,
          letterRendering: true,
          useCORS: true,
          logging: false,
          scrollY: 0,
          scrollX: 0,
          backgroundColor: '#ffffff',
          windowWidth: elementWidth,
        },
        jsPDF: {
          unit: 'mm',
          format: [targetWidthMm, targetHeightMm],
          orientation: targetWidthMm > targetHeightMm ? 'landscape' : 'portrait',
          compress: true, // Nén stream dữ liệu PDF giúp dung lượng file gọn nhẹ
        },
        pagebreak: { mode: [] }, // Tự động hiển thị 1 trang duy nhất không tách trang
      };

      await html2pdf().set(opt).from(printElement).save();
      message.success({ content: 'Xuất file PDF chất lượng cao (300 DPI) thành công!', key: 'pdf_export' });
    } catch (err) {
      console.warn('html2pdf fallback sang iframe print:', err);
      handlePrint(true, targetLayout);
    } finally {
      setExportingPdf(false);
    }
  };

  // Xuất file Excel định dạng chuẩn
  const handleExportExcel = async () => {
    if (printSchedules.length === 0) {
      message.warning('Không có lịch công tác nào để xuất file Excel.');
      return;
    }

    try {
      setExportingExcel(true);
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Trường Cao đẳng Bách Khoa Nam Sài Gòn';
      workbook.created = new Date();

      const ws = workbook.addWorksheet('Lịch Công Tác', {
        pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
      });

      ws.columns = [
        { key: 'colDate', width: 22 },
        { key: 'colTime', width: 16 },
        { key: 'colContent', width: 44 },
        { key: 'colParticipants', width: 26 },
        { key: 'colLocation', width: 24 },
        { key: 'colNotes', width: 22 },
      ];

      const thinBorder = {
        top: { style: 'thin', color: { argb: 'FF999999' } },
        left: { style: 'thin', color: { argb: 'FF999999' } },
        bottom: { style: 'thin', color: { argb: 'FF999999' } },
        right: { style: 'thin', color: { argb: 'FF999999' } },
      };

      // Header trường học
      const r1 = ws.addRow(['ỦY BAN NHÂN DÂN THÀNH PHỐ HỒ CHÍ MINH', '', '', '', '', '']);
      ws.mergeCells(`A${r1.number}:F${r1.number}`);
      r1.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true };
      r1.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

      const r2 = ws.addRow(['TRƯỜNG CAO ĐẲNG BÁCH KHOA NAM SÀI GÒN', '', '', '', '', '']);
      ws.mergeCells(`A${r2.number}:F${r2.number}`);
      r2.getCell(1).font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FF003366' } };
      r2.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

      ws.addRow([]);

      const rTitle = ws.addRow(['LỊCH CÔNG TÁC NHÀ TRƯỜNG', '', '', '', '', '']);
      ws.mergeCells(`A${rTitle.number}:F${rTitle.number}`);
      rTitle.getCell(1).font = { name: 'Times New Roman', size: 15, bold: true, color: { argb: 'FF003366' } };
      rTitle.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

      const rSub = ws.addRow([printTitleInfo.subTitle, '', '', '', '', '']);
      ws.mergeCells(`A${rSub.number}:F${rSub.number}`);
      rSub.getCell(1).font = { name: 'Times New Roman', size: 11, italic: true };
      rSub.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

      const rExportTime = ws.addRow([`Thời gian xuất: ${dayjs().format('DD/MM/YYYY HH:mm')}`, '', '', '', '', '']);
      ws.mergeCells(`A${rExportTime.number}:F${rExportTime.number}`);
      rExportTime.getCell(1).font = { name: 'Times New Roman', size: 10, italic: true, color: { argb: 'FF666666' } };
      rExportTime.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

      ws.addRow([]);

      const headerRow = ws.addRow([
        'Thứ, Ngày',
        'Thời gian',
        'Nội dung công tác',
        'Thành phần',
        'Địa điểm',
        'Ghi chú',
      ]);
      headerRow.height = 26;
      for (let c = 1; c <= 6; c++) {
        const cell = headerRow.getCell(c);
        cell.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF003366' },
        };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = thinBorder;
      }

      groupedPrintSchedules.forEach((group) => {
        const startRow = ws.lastRow.number + 1;
        const d = dayjs(group.dateStr);
        const dayOfWeek = d.format('dddd');
        const capDay = dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1);
        const dateLabel = `${capDay}\n${d.format('DD/MM/YYYY')}`;

        group.items.forEach((item) => {
          const timeText =
            item.startTime && item.endTime
              ? `${item.startTime} - ${item.endTime}`
              : item.startTime
              ? `${item.startTime}`
              : 'Cả ngày';

          let contentText = item.content || '';
          if (item.host) {
            contentText += `\nChủ trì: ${item.host}`;
          }

          const isMultiDay =
            item.startDate &&
            item.endDate &&
            dayjs(item.startDate).format('YYYY-MM-DD') !== dayjs(item.endDate).format('YYYY-MM-DD');
          if (isMultiDay) {
            contentText += `\n(Diễn ra từ ${dayjs(item.startDate).format('DD/MM')} đến ${dayjs(item.endDate).format('DD/MM')})`;
          }

          const row = ws.addRow([
            dateLabel,
            timeText,
            contentText,
            item.participants || '',
            item.location || '',
            item.notes || '',
          ]);

          row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
          row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
          row.getCell(3).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
          row.getCell(4).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
          row.getCell(5).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
          row.getCell(6).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

          for (let c = 1; c <= 6; c++) {
            row.getCell(c).font = { name: 'Times New Roman', size: 11 };
            row.getCell(c).border = thinBorder;
          }
        });

        const endRow = ws.lastRow.number;
        if (endRow > startRow) {
          ws.mergeCells(`A${startRow}:A${endRow}`);
        }
      });

      ws.addRow([]);
      ws.addRow([]);

      const sigRow1 = ws.addRow(['', '', '', '', 'TP. Hồ Chí Minh, ngày ... tháng ... năm ' + dayjs().format('YYYY'), '']);
      ws.mergeCells(`E${sigRow1.number}:F${sigRow1.number}`);
      sigRow1.getCell(5).font = { name: 'Times New Roman', size: 11, italic: true };
      sigRow1.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };

      const sigRow2 = ws.addRow(['', '', '', '', 'HIỆU TRƯỞNG', '']);
      ws.mergeCells(`E${sigRow2.number}:F${sigRow2.number}`);
      sigRow2.getCell(5).font = { name: 'Times New Roman', size: 11, bold: true };
      sigRow2.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };

      const sigRow3 = ws.addRow(['', '', '', '', '(Ký, đóng dấu)', '']);
      ws.mergeCells(`E${sigRow3.number}:F${sigRow3.number}`);
      sigRow3.getCell(5).font = { name: 'Times New Roman', size: 10, italic: true };
      sigRow3.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${printTitleInfo.fileName}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);

      message.success('Xuất file Excel thành công!');
    } catch (err) {
      console.error('Lỗi xuất Excel:', err);
      message.error('Không thể xuất file Excel: ' + (err.message || ''));
    } finally {
      setExportingExcel(false);
    }
  };

  // Tải file Excel mẫu nhập lịch công tác
  const handleDownloadTemplate = async () => {
    try {
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Mau_Nhap_Lich');

      ws.columns = [
        { header: 'Ngày (DD/MM/YYYY)', key: 'date', width: 20 },
        { header: 'Giờ bắt đầu (HH:mm)', key: 'startTime', width: 20 },
        { header: 'Giờ kết thúc (HH:mm)', key: 'endTime', width: 20 },
        { header: 'Nội dung công tác (*)', key: 'content', width: 45 },
        { header: 'Thành phần tham dự', key: 'participants', width: 30 },
        { header: 'Địa điểm', key: 'location', width: 25 },
        { header: 'Chủ trì', key: 'host', width: 25 },
        { header: 'Ghi chú', key: 'notes', width: 25 },
      ];

      // Format header
      const headerRow = ws.getRow(1);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11, name: 'Times New Roman' };
      headerRow.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      headerRow.height = 30;

      for (let i = 1; i <= 8; i++) {
        headerRow.getCell(i).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF003366' },
        };
        headerRow.getCell(i).border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      }

      // Thêm một số dòng mẫu
      const sampleRows = [
        [
          dayjs().format('DD/MM/YYYY'),
          '08:00',
          '10:30',
          'Họp Ban Giám Hiệu thường kỳ đầu tuần',
          'Ban Giám Hiệu, Trưởng các Phòng, Khoa',
          'Phòng họp Ban Giám Hiệu',
          'Hiệu trưởng',
          'Các đơn vị chuẩn bị báo cáo tiến độ tuần',
        ],
        [
          dayjs().format('DD/MM/YYYY'),
          '14:00',
          '16:30',
          'Làm việc với Đoàn công tác Sở GD&ĐT TP.HCM',
          'Ban Giám Hiệu, Phòng Đào tạo',
          'Phòng HĐTT',
          'Hiệu trưởng',
          'Phòng Đào tạo chuẩn bị tài liệu tiếp đoàn',
        ],
        [
          dayjs().add(1, 'day').format('DD/MM/YYYY'),
          '09:00',
          '11:00',
          'Tập huấn ứng dụng công nghệ thông tin và số hóa văn bản',
          'Toàn thể cán bộ, giảng viên, nhân viên',
          'Hội trường A',
          'Phó Hiệu trưởng',
          'Tổ CNTT chuẩn bị âm thanh, máy chiếu',
        ],
      ];

      sampleRows.forEach((rowValues) => {
        const row = ws.addRow(rowValues);
        row.font = { name: 'Times New Roman', size: 11 };
        row.alignment = { vertical: 'middle', wrapText: true };
        row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };

        for (let c = 1; c <= 8; c++) {
          row.getCell(c).border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' },
          };
        }
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Mau_Nhap_Lich_Cong_Tac_NSG.xlsx';
      a.click();
      window.URL.revokeObjectURL(url);
      message.success('Đã tải xuống file mẫu nhập lịch công tác!');
    } catch (err) {
      console.error('Lỗi tải template Excel:', err);
      message.error('Không thể tạo file mẫu Excel: ' + (err.message || ''));
    }
  };

  // Thực hiện import file Excel lịch công tác
  const handleExecuteImport = async () => {
    if (!importFile) {
      message.warning('Vui lòng chọn file Excel (.xlsx) để import.');
      return;
    }

    try {
      setImporting(true);
      const formData = new FormData();
      formData.append('file', importFile);

      const res = await importWorkSchedules(formData);
      if (res && res.success) {
        message.success(res.message || 'Import lịch công tác thành công!');
        setImportModalVisible(false);
        setImportFile(null);
        loadData();
      } else {
        message.error(res?.message || 'Import thất bại.');
      }
    } catch (err) {
      console.error('Lỗi import:', err);
      message.error(err?.response?.data?.message || 'Có lỗi xảy ra trong quá trình import lịch công tác.');
    } finally {
      setImporting(false);
    }
  };


  const getDayLabel = (dateStr, isToday) => {
    const d = dayjs(dateStr);
    const dayOfWeek = d.format('dddd'); // Thứ Hai, Thứ Ba...
    const capitalizedDay = dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1);
    const formattedDate = d.format('DD/MM/YYYY');

    if (isToday) {
      return (
        <span className="flex items-center gap-2">
          <span className="text-white font-bold tracking-wide">
            {capitalizedDay}, {formattedDate}
          </span>
          <span className="bg-amber-400 text-slate-900 text-[11px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-xs animate-pulse">
            Hôm nay
          </span>
        </span>
      );
    }

    return (
      <span className="font-bold text-white tracking-wide">
        {capitalizedDay}, {formattedDate}
      </span>
    );
  };

  const renderStatusTag = (status, rejectionReason) => {
    switch (status) {
      case 'APPROVED':
        return <Tag color="success" className="font-medium text-xs">Đã duyệt</Tag>;
      case 'PENDING':
        return <Tag color="warning" className="font-medium text-xs">Chờ duyệt</Tag>;
      case 'REJECTED':
        return (
          <Tooltip title={rejectionReason ? `Lý do: ${rejectionReason}` : 'Bị từ chối'}>
            <Tag color="error" className="cursor-help font-medium text-xs">Từ chối</Tag>
          </Tooltip>
        );
      default:
        return <Tag>{status}</Tag>;
    }
  };

  return (
    <div className="w-full min-h-screen p-2 sm:p-4 md:p-6 bg-slate-50/50 space-y-3 sm:space-y-4">
      {/* Banner Tiêu đề & Nút Thao tác */}
      <div className="bg-white rounded-2xl shadow-xs border border-gray-100 p-4 sm:p-5 md:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-blue-50 flex items-center justify-center text-blue-700 text-xl sm:text-2xl shadow-inner shrink-0">
              <CalendarOutlined />
            </div>
            <div>
              <h1 className="text-base sm:text-xl font-bold text-[#003366] leading-tight">
                Lịch Công Tác Nhà Trường
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                Lịch họp, hội nghị, sự kiện và chương trình công tác của Ban Giám Hiệu & các Đơn vị
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              icon={<PrinterOutlined />}
              onClick={() => setPrintModalVisible(true)}
              className="border-gray-300 text-gray-700 hover:bg-gray-50 text-xs sm:text-sm h-9 flex-1 sm:flex-none"
            >
              In lịch tuần
            </Button>

            <Button
              icon={<ReloadOutlined />}
              onClick={() => loadData()}
              loading={loading}
              className="text-xs sm:text-sm h-9 flex-1 sm:flex-none"
            >
              Làm mới
            </Button>

            {/* Manager, Hiệu trưởng, Admin, Cấp trưởng & Cấp phó: Mẫu lịch lặp lại định kỳ */}
            {(canDirectAdd || isCapTruong || isCapPho) && (
              <Button
                icon={<SyncOutlined />}
                onClick={() => setRecurringModalVisible(true)}
                className="border-indigo-500 text-indigo-700 hover:bg-indigo-50 hover:border-indigo-600 text-xs sm:text-sm font-semibold h-9 flex-1 sm:flex-none shadow-2xs"
              >
                Mẫu lịch lặp lại
              </Button>
            )}

            {/* Manager, Hiệu trưởng, Admin, Cấp trưởng & Cấp phó: Import lịch từ Excel */}
            {(canDirectAdd || isCapTruong || isCapPho) && (
              <Button
                icon={<UploadOutlined />}
                onClick={() => {
                  setImportFile(null);
                  setImportModalVisible(true);
                }}
                className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-700 text-xs sm:text-sm font-semibold h-9 flex-1 sm:flex-none"
              >
                Import lịch công tác
              </Button>
            )}

            {/* Manager & BGH: Thêm trực tiếp */}
            {canDirectAdd && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={handleOpenCreate}
                className="bg-[#003366] hover:bg-[#002244] text-xs sm:text-sm font-semibold h-9 w-full sm:w-auto"
              >
                Ban hành lịch công tác
              </Button>
            )}

            {/* Cấp trưởng: Đăng ký lịch gửi BGH duyệt */}
            {canRegister && !canDirectAdd && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={handleOpenCreate}
                className="bg-[#0284c7] hover:bg-[#0369a1] text-xs sm:text-sm font-semibold h-9 w-full sm:w-auto"
              >
                Đăng ký lịch công tác
              </Button>
            )}
          </div>
        </div>

        {/* Thanh tìm kiếm & bộ lọc */}
        <div className="mt-4 pt-4 border-t border-gray-100 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 sm:gap-3">
          <Input
            placeholder="Tìm theo nội dung, địa điểm, thành phần..."
            prefix={<SearchOutlined className="text-gray-400" />}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onPressEnter={handleSearch}
            allowClear
            className="w-full sm:flex-1 sm:min-w-[240px] text-xs sm:text-sm h-9 rounded-lg"
          />

          <DatePicker.RangePicker
            value={dateRange}
            onChange={(val) => setDateRange(val)}
            format="DD/MM/YYYY"
            placeholder={['Từ ngày', 'Đến ngày']}
            className="w-full sm:w-64 text-xs sm:text-sm h-9 rounded-lg"
          />

          <div className="flex items-center gap-2">
            <Button type="primary" onClick={handleSearch} className="bg-[#003366] hover:bg-[#002244] text-xs sm:text-sm h-9 px-4 rounded-lg flex-1 sm:flex-none">
              Lọc
            </Button>

            {(keyword || dateRange) && (
              <Button onClick={handleResetFilters} className="text-xs sm:text-sm h-9 rounded-lg flex-1 sm:flex-none">
                Xóa bộ lọc
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Tabs chuyển đổi */}
      <Card className="shadow-xs border border-gray-100 rounded-2xl w-full">
        <Tabs
          activeKey={activeTab}
          onChange={(key) => setActiveTab(key)}
          type="card"
          className="work-schedule-tabs"
          items={[
            {
              key: 'upcoming',
              label: (
                <span className="flex items-center gap-1.5 font-semibold text-xs sm:text-sm px-1">
                  <CalendarOutlined />
                  Lịch hiện tại & Sắp tới
                </span>
              ),
            },
            {
              key: 'past',
              label: (
                <span className="flex items-center gap-1.5 font-semibold text-xs sm:text-sm px-1">
                  <HistoryOutlined />
                  Những ngày đã qua
                </span>
              ),
            },
            ...(!hideMyRegisteredTab
              ? [
                  {
                    key: 'my_registered',
                    label: (
                      <span className="flex items-center gap-1.5 font-semibold text-xs sm:text-sm px-1">
                        <UserOutlined />
                        Lịch tôi đã đăng ký
                      </span>
                    ),
                  },
                ]
              : []),
            ...(canApprove
              ? [
                  {
                    key: 'pending',
                    label: (
                      <span className="flex items-center gap-1.5 font-semibold text-xs sm:text-sm px-1">
                        <ClockCircleTwoTone twoToneColor="#faad14" />
                        {(isAdminUser || isManagerUser) ? 'Lịch đăng ký / Chờ xét duyệt' : 'Chờ xét duyệt'}
                        {pendingCount > 0 && (
                          <Badge count={pendingCount} size="small" className="ml-1" />
                        )}
                      </span>
                    ),
                  },
                ]
              : []),
          ]}
        />

        {/* Bộ lọc trạng thái cho Tab Lịch tôi đã đăng ký và Tab Chờ xét duyệt của Admin / Manager */}
        {((activeTab === 'my_registered' && !hideMyRegisteredTab) || (activeTab === 'pending' && (isAdminUser || isManagerUser))) && (
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 mt-2 mb-4 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700 shrink-0">Trạng thái:</span>
              </div>
              <div className="w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                <Segmented
                  size="small"
                  className="max-w-full"
                  value={approvalStatusFilter}
                  onChange={handleStatusFilterChange}
                  options={[
                    {
                      label: <span className="px-1 text-xs font-medium whitespace-nowrap">Tất cả lịch</span>,
                      value: 'ALL',
                    },
                    {
                      label: (
                        <span className="flex items-center gap-1 px-1 text-xs font-medium whitespace-nowrap">
                          <span className="w-2 h-2 rounded-full bg-amber-500 inline-block shrink-0"></span>
                          <span>Chờ duyệt</span>
                          {activeTab === 'pending' && pendingCount > 0 && (
                            <span className="bg-amber-500 text-white text-[10px] px-1 py-0 rounded-full font-bold leading-tight">
                              {pendingCount}
                            </span>
                          )}
                        </span>
                      ),
                      value: 'PENDING',
                    },
                    {
                      label: (
                        <span className="flex items-center gap-1 px-1 text-xs font-medium whitespace-nowrap">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block shrink-0"></span>
                          <span>Đã duyệt</span>
                        </span>
                      ),
                      value: 'APPROVED',
                    },
                    {
                      label: (
                        <span className="flex items-center gap-1 px-1 text-xs font-medium whitespace-nowrap">
                          <span className="w-2 h-2 rounded-full bg-rose-500 inline-block shrink-0"></span>
                          <span>Từ chối</span>
                        </span>
                      ),
                      value: 'REJECTED',
                    },
                  ]}
                />
              </div>
            </div>
            <div className="text-[11px] sm:text-xs text-slate-500 italic">
              {activeTab === 'pending'
                ? 'Hiển thị tất cả các lịch do Phó Hiệu trưởng và Cấp trưởng đăng ký'
                : 'Xem danh sách lịch do bạn đăng ký: chưa duyệt, đã duyệt và từ chối'}
            </div>
          </div>
        )}

        {/* Banner thông báo trạng thái đồng bộ nếu có lỗi kết nối backend */}
        {fetchError && (
          <Alert
            type={fetchError.type || 'warning'}
            showIcon
            message={fetchError.title}
            description={fetchError.description}
            action={
              <Button size="small" type="primary" onClick={() => loadData()} className="bg-amber-600 border-none text-xs">
                Thử lại
              </Button>
            }
            className="mb-4 rounded-xl border border-amber-200"
          />
        )}

        {/* Nội dung danh sách dạng BẢNG (Table) */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center">
            <Spin size="large" />
            <span className="mt-3 text-xs sm:text-sm text-gray-500">Đang tải dữ liệu lịch công tác...</span>
          </div>
        ) : groupedSchedules.length === 0 ? (
          <div className="py-16">
            <Empty
              description={
                <span className="text-gray-500 text-xs sm:text-sm">
                  {activeTab === 'upcoming'
                    ? 'Không có lịch công tác nào trong thời gian tới.'
                    : activeTab === 'past'
                    ? 'Không có lịch công tác nào trong những ngày đã qua.'
                    : activeTab === 'my_registered'
                    ? 'Không có lịch công tác nào phù hợp với bộ lọc.'
                    : 'Không có lịch công tác nào phù hợp với bộ lọc.'}
                </span>
              }
            />
          </div>
        ) : (
          <div className="space-y-6 mt-2">
            <div className="flex items-center justify-between text-xs text-gray-500 italic pb-1">
              <span className="block sm:hidden text-[11px] text-amber-600 font-medium">
                👉 Vuốt ngang bảng để xem đầy đủ các cột thông tin
              </span>
              <span className="hidden sm:inline">
                Tổng cộng: <b className="text-slate-800">{schedules.length}</b> lịch công tác
              </span>
            </div>

            {paginatedGroups.map((group) => (
              <div
                key={group.dateStr}
                className={`rounded-xl border transition-all overflow-hidden ${
                  group.isToday
                    ? 'border-blue-400 ring-2 ring-blue-100 shadow-md'
                    : 'border-slate-300 bg-white shadow-xs'
                }`}
              >
                {/* Header Ngày */}
                <div
                  className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-white transition-all ${
                    group.isToday
                      ? 'bg-gradient-to-r from-[#002b55] via-[#004b99] to-[#0284c7]'
                      : 'bg-[#003366]'
                  }`}
                >
                  <div className="font-bold text-xs sm:text-sm md:text-base flex items-center gap-2 uppercase tracking-wide text-white">
                    <CalendarOutlined className="text-base text-cyan-300 shrink-0" />
                    <div className="text-white">{getDayLabel(group.dateStr, group.isToday)}</div>
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    group.isToday
                      ? 'bg-white/25 text-white border border-white/30'
                      : 'bg-white/15 text-blue-100'
                  }`}>
                    {group.items.length} sự kiện
                  </span>
                </div>

                {/* BẢNG LỊCH (TABLE) */}
                <div className="overflow-x-auto w-full bg-white">
                  <table className={`w-full ${showApprovalCol ? 'min-w-[1060px]' : 'min-w-[960px]'} border-collapse text-xs sm:text-sm`}>
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold text-xs border-b border-slate-300">
                        <th className="p-2.5 text-center w-28 border-r border-slate-200 shrink-0">Thời gian</th>
                        <th className="p-2.5 text-left min-w-[200px] border-r border-slate-200">Nội dung công tác</th>
                        <th className="p-2.5 text-left w-64 sm:w-72 border-r border-slate-200">Thành phần</th>
                        <th className="p-2.5 text-left w-40 border-r border-slate-200">Địa điểm</th>
                        {showApprovalCol && (
                          <th className="p-2.5 text-left w-44 border-r border-slate-200">Đăng ký / Duyệt</th>
                        )}
                        <th className="p-2.5 text-left w-36 border-r border-slate-200">
                          {showApprovalCol ? 'Trạng thái & Ghi chú' : 'Ghi chú'}
                        </th>
                        <th className="p-2.5 text-center w-24 shrink-0">Thao tác</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-200">
                      {group.items.map((item, idx) => {
                        const isOwner =
                          item.createdBy?._id?.toString() === currentUserId ||
                          item.createdBy?.toString() === currentUserId;

                        // Quyền sửa / xóa:
                        // - Với lịch đã duyệt (status === 'APPROVED' hoặc ở tab lịch chung upcoming/past):
                        //   CHỈ CÓ admin, manager và Hiệu trưởng, Q.Hiệu trưởng mới có quyền sửa/xóa; các BGH khác (PHT) không có quyền.
                        // - Với lịch chưa duyệt (status !== 'APPROVED'):
                        //   + BGH được phân công duyệt (targetApprover === currentUserId) hoặc admin/manager
                        //   + Hoặc người tạo (isOwner)
                        const isTargetApprover =
                          item.targetApprover?._id?.toString() === currentUserId ||
                          item.targetApprover?.toString() === currentUserId ||
                          (!item.targetApprover && userRoleInfo?.isBGH);

                        const canEditItem =
                          item.status === 'APPROVED'
                            ? canEditApproved
                            : isOwner || userRoleInfo?.isAdmin || userRoleInfo?.isManager || isTargetApprover;

                        const canDeleteItem =
                          item.status === 'APPROVED'
                            ? canEditApproved
                            : isOwner || userRoleInfo?.isAdmin || userRoleInfo?.isManager || isTargetApprover;

                        const isMultiDay =
                          item.startDate &&
                          item.endDate &&
                          dayjs(item.startDate).format('YYYY-MM-DD') !== dayjs(item.endDate).format('YYYY-MM-DD');

                        const timeDisplay =
                          item.startTime && item.endTime
                            ? `${item.startTime} - ${item.endTime}`
                            : item.startTime
                            ? `Từ ${item.startTime}`
                            : 'Cả ngày';

                        return (
                          <tr
                            key={item._id}
                            onClick={() => handleOpenDetail(item)}
                            className={`cursor-pointer hover:bg-blue-50/70 transition-colors ${
                              idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'
                            }`}
                          >
                            {/* Cột 1: Thời gian */}
                            <td className="p-2.5 text-center align-top whitespace-nowrap border-r border-slate-200">
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 text-blue-900 font-bold text-xs border border-blue-200">
                                <ClockCircleOutlined className="text-blue-600 text-xs" />
                                {timeDisplay}
                              </span>
                              {isMultiDay && (
                                <div className="mt-1">
                                  <Tag color="cyan" className="text-[10px] rounded mr-0 font-semibold px-1.5 py-0.5 border-cyan-200 bg-cyan-50 text-cyan-800">
                                    {dayjs(item.startDate).format('DD/MM')} → {dayjs(item.endDate).format('DD/MM/YYYY')}
                                  </Tag>
                                </div>
                              )}
                            </td>

                            {/* Cột 2: Nội dung công tác */}
                            <td className="p-2.5 align-top border-r border-slate-200">
                              <div className="font-semibold text-slate-900 leading-snug break-words whitespace-pre-wrap">
                                {item.content}
                              </div>
                              {item.host && (
                                <div className="mt-1.5">
                                  <Tag color="purple" className="text-[11px] rounded mr-0 font-medium">
                                    <b>Chủ trì:</b> {item.host}
                                  </Tag>
                                </div>
                              )}
                            </td>

                            {/* Cột 3: Thành phần */}
                            <td className="p-2.5 align-top text-slate-700 border-r border-slate-200">
                              {item.participants ? (
                                <div className="flex items-start gap-1.5 break-words">
                                  <TeamOutlined className="text-blue-500 mt-0.5 shrink-0" />
                                  <span>{item.participants}</span>
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">--</span>
                              )}
                            </td>

                            {/* Cột 4: Địa điểm */}
                            <td className="p-2.5 align-top text-slate-700 border-r border-slate-200">
                              {item.location ? (
                                <div className="flex items-start gap-1.5 break-words font-medium text-slate-800">
                                  <EnvironmentOutlined className="text-red-500 mt-0.5 shrink-0" />
                                  <span>{item.location}</span>
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">--</span>
                              )}
                            </td>

                            {/* Cột 5: Đăng ký / Duyệt (Chỉ hiển thị ở tab Chờ xét duyệt và Lịch tôi đã đăng ký) */}
                            {showApprovalCol && (
                              <td className="p-2.5 align-top text-xs space-y-1 border-r border-slate-200">
                                {item.createdBy?.name && (
                                  <div className="text-slate-600">
                                    <span className="text-slate-400">
                                      {item.createdBy?.role === 'manager' || item.isDirectIssuedByManager ? 'Ban hành: ' : 'Đăng ký: '}
                                    </span>
                                    <b className="text-slate-800">{item.createdBy.name}</b>
                                    {(item.createdBy?.role === 'manager' || item.isDirectIssuedByManager) && (
                                      <Tag color="purple" className="text-[10px] ml-1 px-1 py-0 border-purple-200 bg-purple-50 text-purple-700 font-normal">Manager</Tag>
                                    )}
                                  </div>
                                )}
                                {item.targetApprover?.name && (
                                  <div className="text-indigo-700">
                                    <span className="text-slate-400">Gửi duyệt: </span>
                                    <b>{item.targetApprover.name}</b>
                                  </div>
                                )}
                                {item.approvedBy?.name &&
                                  item.createdBy?.role !== 'manager' &&
                                  !item.isDirectIssuedByManager &&
                                  item.approvedBy?._id?.toString() !== item.createdBy?._id?.toString() && (
                                    <div className="text-emerald-700">
                                      <span className="text-slate-400">Đã duyệt: </span>
                                      <b>{item.approvedBy.name}</b>
                                    </div>
                                  )}
                              </td>
                            )}


                            {/* Cột 6: Trạng thái & Ghi chú */}
                            <td className="p-2.5 align-top text-xs space-y-1.5 border-r border-slate-200">
                              {showApprovalCol && (
                                <div>{renderStatusTag(item.status, item.rejectionReason)}</div>
                              )}
                              {item.notes ? (
                                <div className="text-slate-600 italic break-words line-clamp-3">
                                  <InfoCircleOutlined className="text-blue-500 mr-1 not-italic" />
                                  {renderTextWithLinks(item.notes)}
                                </div>
                              ) : !showApprovalCol ? (
                                <span className="text-slate-400 italic">--</span>
                              ) : null}
                              {item.status === 'REJECTED' && item.rejectionReason && (
                                <div className="text-red-600 text-[11px] bg-red-50 p-1.5 rounded border border-red-200">
                                  <b>Lý do:</b> {item.rejectionReason}
                                </div>
                              )}
                            </td>

                            {/* Cột 7: Thao tác */}
                            <td 
                              className="p-2.5 text-center align-middle whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center justify-center gap-1.5">
                                {/* Xem chi tiết lịch (Hiển thị cho tất cả đối tượng: BGH, Manager, Cấp trưởng, Cấp phó, GV/CV) */}
                                <Tooltip title="Xem chi tiết lịch">
                                  <Button
                                    size="small"
                                    icon={<EyeOutlined className="text-slate-600 text-xs" />}
                                    onClick={() => handleOpenDetail(item)}
                                    className="h-7 w-7 flex items-center justify-center p-0 rounded-md border-slate-300 hover:border-blue-500 hover:text-blue-600 bg-white shadow-2xs"
                                  />
                                </Tooltip>

                                {/* Duyệt / Từ chối (chỉ BGH/Manager khi status PENDING) */}
                                {canApprove && item.status === 'PENDING' && (
                                  <>
                                    <Tooltip title="Phê duyệt lịch">
                                      <Button
                                        type="primary"
                                        size="small"
                                        icon={<CheckOutlined className="text-white text-xs" />}
                                        onClick={() => handleApprove(item._id)}
                                        className="bg-emerald-600 hover:bg-emerald-700 border-none h-7 w-7 flex items-center justify-center p-0 rounded-md shadow-2xs"
                                      />
                                    </Tooltip>

                                    <Tooltip title="Từ chối lịch">
                                      <Button
                                        danger
                                        size="small"
                                        icon={<CloseOutlined className="text-xs" />}
                                        onClick={() => handleOpenReject(item._id)}
                                        className="h-7 w-7 flex items-center justify-center p-0 rounded-md border-red-300 text-red-600 hover:bg-red-50"
                                      />
                                    </Tooltip>
                                  </>
                                )}

                                {/* Sửa (chỉ BGH nếu đã duyệt, hoặc người tạo khi chưa duyệt) */}
                                {canEditItem && (
                                  <Tooltip title="Chỉnh sửa lịch">
                                    <Button
                                      size="small"
                                      icon={<EditOutlined className="text-blue-600 text-xs" />}
                                      onClick={() => handleOpenEdit(item)}
                                      className="h-7 w-7 flex items-center justify-center p-0 rounded-md border-blue-200 hover:bg-blue-50"
                                    />
                                  </Tooltip>
                                )}

                                {/* Xóa */}
                                {canDeleteItem && (
                                  <Popconfirm
                                    title="Xác nhận xóa lịch công tác này?"
                                    onConfirm={() => handleDelete(item._id)}
                                    okText="Xóa"
                                    cancelText="Hủy"
                                    okButtonProps={{ danger: true }}
                                  >
                                    <Tooltip title="Xóa lịch">
                                      <Button
                                        danger
                                        size="small"
                                        icon={<DeleteOutlined className="text-xs" />}
                                        className="h-7 w-7 flex items-center justify-center p-0 rounded-md"
                                      />
                                    </Tooltip>
                                  </Popconfirm>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            {/* Phân trang */}
            {groupedSchedules.length > 0 && (
              <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
                <span className="text-xs text-slate-500 font-medium">
                  Hiển thị từ ngày <b>{(currentPage - 1) * pageSize + 1}</b> - <b>{Math.min(currentPage * pageSize, groupedSchedules.length)}</b> trong tổng số <b>{groupedSchedules.length}</b> ngày ({schedules.length} lịch công tác)
                </span>
                <Pagination
                  current={currentPage}
                  pageSize={pageSize}
                  total={groupedSchedules.length}
                  onChange={(page, size) => {
                    setCurrentPage(page);
                    setPageSize(size);
                    window.scrollTo({ top: 250, behavior: 'smooth' });
                  }}
                  showSizeChanger
                  showLessItems
                  responsive
                  pageSizeOptions={['5', '10', '15', '20']}
                  size="small"
                />
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Modal Xem Chi Tiết Lịch Công Tác */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-[#003366]">
            <CalendarOutlined className="text-blue-600 text-lg" />
            <span>Chi Tiết Lịch Công Tác</span>
          </div>
        }
        open={detailModalVisible}
        onCancel={() => setDetailModalVisible(false)}
        footer={[
          <Button key="close" type="primary" onClick={() => setDetailModalVisible(false)} className="bg-[#003366]">
            Đóng
          </Button>,
        ]}
        width={680}
        destroyOnClose
      >
        {detailItem && (
          <div className="py-2 space-y-4 text-xs sm:text-sm">
            {/* Nội dung chính */}
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div className="text-xs text-slate-500 font-medium uppercase tracking-wider mb-1">
                Nội dung cuộc họp / công tác:
              </div>
              <div className="font-bold text-slate-900 text-sm sm:text-base leading-relaxed whitespace-pre-wrap">
                {detailItem.content}
              </div>
              {detailItem.host && (
                <div className="mt-2 text-xs">
                  <Tag color="purple" className="font-semibold">
                    Chủ trì: {detailItem.host}
                  </Tag>
                </div>
              )}
            </div>

            {/* Thông tin thời gian, địa điểm */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-white p-3 rounded-lg border border-slate-200">
                <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 mb-1">
                  <ClockCircleOutlined className="text-blue-600" />
                  <span>Thời gian</span>
                </div>
                <div className="font-semibold text-slate-800">
                  {dayjs(detailItem.startDate).format('DD/MM/YYYY')}
                  {detailItem.endDate &&
                    dayjs(detailItem.startDate).format('YYYY-MM-DD') !== dayjs(detailItem.endDate).format('YYYY-MM-DD') && (
                      <span> → {dayjs(detailItem.endDate).format('DD/MM/YYYY')}</span>
                    )}
                </div>
                <div className="text-xs text-blue-700 font-bold mt-0.5">
                  {detailItem.startTime && detailItem.endTime
                    ? `${detailItem.startTime} - ${detailItem.endTime}`
                    : detailItem.startTime
                    ? `Từ ${detailItem.startTime}`
                    : 'Cả ngày'}
                </div>
              </div>

              <div className="bg-white p-3 rounded-lg border border-slate-200">
                <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 mb-1">
                  <EnvironmentOutlined className="text-red-500" />
                  <span>Địa điểm</span>
                </div>
                <div className="font-semibold text-slate-800">
                  {detailItem.location || <span className="text-slate-400 italic">Chưa xác định</span>}
                </div>
              </div>
            </div>

            {/* Thành phần */}
            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <div className="text-xs text-slate-400 font-medium flex items-center gap-1.5 mb-1">
                <TeamOutlined className="text-blue-500" />
                <span>Thành phần tham dự</span>
              </div>
              <div className="text-slate-800 leading-normal">
                {detailItem.participants || <span className="text-slate-400 italic">Không có thông tin</span>}
              </div>
            </div>

            {/* Quy trình đăng ký & phê duyệt */}
            <div className="bg-white p-3 rounded-lg border border-slate-200">
              <div className="text-xs text-slate-400 font-medium mb-2">Quy trình đăng ký & Phê duyệt</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-slate-400 block">Người đăng ký:</span>
                  <b className="text-slate-800">{detailItem.createdBy?.name || '--'}</b>
                </div>
                <div>
                  <span className="text-slate-400 block">Gửi BGH duyệt:</span>
                  <b className="text-indigo-700">
                    {detailItem.targetApprover?.name ||
                      detailItem.targetApprover?.fullName ||
                      (detailItem.targetApprover && typeof detailItem.targetApprover === 'string'
                        ? (bghUsers.find((u) => u._id === detailItem.targetApprover)?.name || detailItem.targetApprover)
                        : (detailItem.approvedBy?.name || detailItem.approvedBy?.fullName || '--'))}
                  </b>
                </div>
                <div>
                  <span className="text-slate-400 block">Trạng thái:</span>
                  <div className="mt-0.5">{renderStatusTag(detailItem.status, detailItem.rejectionReason)}</div>
                </div>
              </div>

              {detailItem.approvedBy &&
                detailItem.createdBy?.role !== 'manager' &&
                !detailItem.isDirectIssuedByManager &&
                detailItem.approvedBy?._id?.toString() !== detailItem.createdBy?._id?.toString() && (
                  <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-emerald-700">
                    <b>Đã phê duyệt bởi:</b> {detailItem.approvedBy?.name}
                    {detailItem.approvedAt && (
                      <span className="text-slate-400 ml-1">
                        ({dayjs(detailItem.approvedAt).format('DD/MM/YYYY HH:mm')})
                      </span>
                    )}
                  </div>
                )}

              {detailItem.status === 'REJECTED' && detailItem.rejectionReason && (
                <div className="mt-2 p-2 bg-red-50 rounded border border-red-200 text-red-700 text-xs">
                  <b>Lý do từ chối:</b> {detailItem.rejectionReason}
                </div>
              )}

            </div>

            {detailItem.notes && (
              <div className="bg-amber-50/60 p-3 rounded-lg border border-amber-200">
                <div className="text-xs text-amber-800 font-semibold mb-1 flex items-center gap-1">
                  <InfoCircleOutlined />
                  <span>Ghi chú:</span>
                </div>
                <div className="text-slate-700 italic text-xs leading-relaxed whitespace-pre-wrap">
                  {renderTextWithLinks(detailItem.notes)}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Thêm / Chỉnh sửa lịch công tác */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-[#003366]">
            <CalendarOutlined className="text-blue-600" />
            <span>
              {editingItem
                ? 'Chỉnh sửa Lịch Công Tác'
                : canDirectAdd
                ? 'Thêm Mới Lịch Công Tác (Ban hành ngay)'
                : userRoleInfo?.isPhoHieuTruong
                ? 'Đăng Ký Lịch Công Tác (Gửi Hiệu trưởng xét duyệt)'
                : 'Đăng Ký Lịch Công Tác (Gửi BGH xét duyệt)'}
            </span>
          </div>
        }
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={handleSave}
        confirmLoading={submitting}
        okText={editingItem ? 'Lưu cập nhật' : canDirectAdd ? 'Ban hành lịch' : 'Gửi đăng ký'}
        cancelText="Hủy"
        width={700}
        destroyOnClose
      >
        <Form form={form} layout="vertical" className="pt-2">
          {(!canDirectAdd || (editingItem && editingItem.status === 'PENDING')) && (
            <Alert
              type="info"
              showIcon
              message="Quy trình đăng ký lịch"
              description={
                userRoleInfo?.isPhoHieuTruong
                  ? 'Lịch sau khi đăng ký sẽ được gửi đến Thầy/Cô Hiệu trưởng để xét duyệt trước khi hiển thị chính thức trên toàn trường.'
                  : 'Lịch sau khi đăng ký sẽ được chuyển đến Ban Giám Hiệu được chỉ định để xét duyệt trước khi hiển thị chính thức trên toàn trường.'
              }
              className="mb-4 text-xs"
            />
          )}

          {(!canDirectAdd || (editingItem && editingItem.status === 'PENDING')) && (
            <Form.Item
              name="targetApprover"
              label={
                <span className="font-semibold text-slate-800">
                  {userRoleInfo?.isPhoHieuTruong ? 'Người duyệt (Hiệu trưởng / Quyền Hiệu trưởng)' : 'Người duyệt (Ban Giám Hiệu)'}{' '}
                  <span className="text-red-500">*</span>
                </span>
              }
              rules={[{ required: true, message: 'Vui lòng chọn người phê duyệt' }]}
            >
              <Select
                placeholder="Chọn Thầy/Cô Ban Giám Hiệu phê duyệt..."
                showSearch
                allowClear
                optionFilterProp="label"
                options={filteredBghUsers.map((u) => {
                  const posTitle = u.position?.positionName || 'Ban Giám Hiệu';
                  const deptTitle = u.department?.departmentName ? ` (${u.department.departmentName})` : '';
                  return {
                    value: u._id,
                    label: `${u.name} - ${posTitle}${deptTitle}`,
                  };
                })}
              />
            </Form.Item>
          )}

          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="startDate"
                label="Ngày bắt đầu"
                rules={[{ required: true, message: 'Vui lòng chọn ngày bắt đầu' }]}
              >
                <DatePicker
                  format="DD/MM/YYYY"
                  className="w-full"
                  placeholder="Chọn ngày bắt đầu"
                  onChange={(val) => {
                    const currentEnd = form.getFieldValue('endDate');
                    if (val && (!currentEnd || currentEnd.isBefore(val, 'day'))) {
                      form.setFieldsValue({ endDate: val });
                    }
                  }}
                />
              </Form.Item>
            </Col>

            <Col xs={24} sm={12}>
              <Form.Item
                name="endDate"
                label="Ngày kết thúc"
                rules={[{ required: true, message: 'Vui lòng chọn ngày kết thúc' }]}
              >
                <DatePicker
                  format="DD/MM/YYYY"
                  className="w-full"
                  placeholder="Chọn ngày kết thúc"
                  disabledDate={(current) => {
                    const start = form.getFieldValue('startDate');
                    return start ? current && current.isBefore(start, 'day') : false;
                  }}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col xs={12} sm={12}>
              <Form.Item name="startTime" label="Giờ bắt đầu">
                <TimePicker format="HH:mm" minuteStep={5} className="w-full" placeholder="Ví dụ: 08:00" />
              </Form.Item>
            </Col>

            <Col xs={12} sm={12}>
              <Form.Item name="endTime" label="Giờ kết thúc">
                <TimePicker format="HH:mm" minuteStep={5} className="w-full" placeholder="Ví dụ: 10:30" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="content"
            label="Nội dung cuộc họp / công tác"
            rules={[{ required: true, message: 'Vui lòng nhập nội dung công tác' }]}
          >
            <TextArea
              rows={3}
              placeholder="Nhập chi tiết nội dung cuộc họp, buổi làm việc hoặc sự kiện..."
            />
          </Form.Item>

          <Form.Item name="host" label="Người chủ trì (tùy chọn)">
            <Input placeholder="Ví dụ: Hiệu trưởng, Phó Hiệu trưởng, Trưởng phòng..." />
          </Form.Item>

          <Form.Item name="participants" label="Thành phần tham dự">
            <Input placeholder="Ví dụ: Ban Giám hiệu, Trưởng các đơn vị, GV Khoa CNTT..." />
          </Form.Item>

          <Form.Item name="location" label="Địa điểm">
            <AutoComplete
              options={LOCATION_SUGGESTIONS.map((loc) => ({ value: loc }))}
              placeholder="Chọn địa điểm gợi ý hoặc tự do gõ nhập nơi tổ chức..."
              filterOption={(inputValue, option) =>
                option?.value?.toUpperCase().indexOf(inputValue.toUpperCase()) !== -1
              }
              allowClear
            />
          </Form.Item>

          <Form.Item name="notes" label="Ghi chú">
            <TextArea
              rows={2}
              placeholder="Ghi chú thêm về tài liệu, chuẩn bị máy chiếu, đường link họp online..."
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal Từ Chối */}
      <Modal
        title="Từ chối lịch công tác"
        open={rejectModalVisible}
        onCancel={() => setRejectModalVisible(false)}
        onOk={handleConfirmReject}
        confirmLoading={rejectSubmitting}
        okText="Xác nhận từ chối"
        okButtonProps={{ danger: true }}
        cancelText="Hủy"
      >
        <div className="py-2">
          <p className="text-xs sm:text-sm text-gray-600 mb-2">
            Vui lòng nhập lý do từ chối để thông báo cho người đăng ký lịch:
          </p>
          <TextArea
            rows={3}
            placeholder="Nhập lý do từ chối..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </div>
      </Modal>

      {/* Modal In & Xuất Lịch Tuần / Ngày */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-slate-800">
            <PrinterOutlined className="text-[#003366] text-lg" />
            <span className="font-bold text-base sm:text-lg">In & Xuất Lịch Công Tác</span>
          </div>
        }
        open={printModalVisible}
        onCancel={() => setPrintModalVisible(false)}
        width={1200}
        style={{ top: 20, maxWidth: '96vw' }}
        bodyStyle={{ maxHeight: 'calc(85vh - 100px)', overflowY: 'auto', padding: '12px 14px' }}
        footer={
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2">
            <div className="text-xs text-slate-500 text-left hidden xl:block truncate max-w-sm">
              💡 <span className="italic">Xuất Excel, In hoặc Xuất PDF lịch công tác.</span>
            </div>
            <div className="flex flex-wrap md:flex-nowrap items-center justify-end gap-2 w-full md:w-auto shrink-0">
              <Button
                key="copy-link"
                size="middle"
                icon={<CopyOutlined />}
                onClick={handleCopyQrLink}
                className="whitespace-nowrap shrink-0 border-blue-500 text-blue-600 hover:bg-blue-50 hover:border-blue-600 font-medium"
              >
                Sao chép liên kết QR
              </Button>
              <Button
                key="close"
                size="middle"
                onClick={() => setPrintModalVisible(false)}
                className="whitespace-nowrap shrink-0"
              >
                Đóng
              </Button>
              <Button
                key="excel"
                size="middle"
                icon={<FileExcelOutlined />}
                loading={exportingExcel}
                onClick={handleExportExcel}
                className="whitespace-nowrap shrink-0 border-emerald-600 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-700 font-medium"
              >
                Xuất Excel
              </Button>
              <Dropdown
                menu={{
                  items: [
                    {
                      key: 'pdf_vertical',
                      label: 'Kiểu dọc',
                      onClick: () => handleExportPdf('vertical'),
                    },
                    {
                      key: 'pdf_classic',
                      label: 'Kiểu cổ điển',
                      onClick: () => handleExportPdf('classic'),
                    },
                  ],
                }}
                placement="topRight"
              >
                <Button
                  key="pdf"
                  size="middle"
                  icon={<FilePdfOutlined />}
                  loading={exportingPdf}
                  className="whitespace-nowrap shrink-0 border-rose-600 text-rose-700 hover:bg-rose-50 hover:border-rose-700 font-medium"
                >
                  Xuất PDF <DownOutlined className="text-xs" />
                </Button>
              </Dropdown>
              <Dropdown
                menu={{
                  items: [
                    {
                      key: 'print_vertical',
                      label: 'Kiểu dọc',
                      onClick: () => handlePrint(false, 'vertical'),
                    },
                    {
                      key: 'print_classic',
                      label: 'Kiểu cổ điển',
                      onClick: () => handlePrint(false, 'classic'),
                    },
                  ],
                }}
                placement="topRight"
              >
                <Button
                  key="print"
                  type="primary"
                  size="middle"
                  icon={<PrinterOutlined />}
                  className="whitespace-nowrap shrink-0 bg-[#003366] hover:bg-[#002244] font-medium shadow-sm"
                >
                  In ngay <DownOutlined className="text-xs" />
                </Button>
              </Dropdown>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Thanh tùy chọn phạm vi in/xuất */}
          <div className="bg-slate-50 p-3 sm:p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Chọn chế độ Tuần / Ngày */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-xs sm:text-sm text-slate-700">Phạm vi:</span>
                <Segmented
                  value={printRangeType}
                  onChange={(val) => setPrintRangeType(val)}
                  options={[
                    { label: '📅 Lịch cả tuần (Thứ 2 - CN)', value: 'week' },
                    { label: '📆 Lịch ngày', value: 'today' },
                  ]}
                  className="bg-white border border-slate-200 font-medium text-xs sm:text-sm"
                />
              </div>

              {/* Điều hướng thời gian */}
              <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto">
                {printRangeType === 'week' ? (
                  <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto">
                    <Button.Group size="middle" className="flex-1 sm:flex-initial flex">
                      <Button
                        icon={<LeftOutlined />}
                        onClick={() => setSelectedPrintDate((prev) => prev.subtract(7, 'day'))}
                        className="flex-1 sm:flex-initial"
                      >
                        Tuần trước
                      </Button>
                      <Button
                        onClick={() => setSelectedPrintDate(dayjs())}
                        className={`flex-1 sm:flex-initial ${selectedPrintDate.isSame(dayjs(), 'week') ? 'font-bold text-blue-700 border-blue-400 bg-blue-50' : ''}`}
                      >
                        Tuần này
                      </Button>
                      <Button
                        onClick={() => setSelectedPrintDate((prev) => prev.add(7, 'day'))}
                        className="flex-1 sm:flex-initial"
                      >
                        Tuần sau <RightOutlined />
                      </Button>
                    </Button.Group>
                    <DatePicker
                      size="middle"
                      value={selectedPrintDate}
                      onChange={(d) => d && setSelectedPrintDate(d)}
                      format="DD/MM/YYYY"
                      placeholder="Chọn tuần"
                      className="w-full sm:w-32"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto">
                    <Button.Group size="middle" className="flex-1 sm:flex-initial flex">
                      <Button
                        icon={<LeftOutlined />}
                        onClick={() => setSelectedPrintDate((prev) => prev.subtract(1, 'day'))}
                        className="flex-1 sm:flex-initial"
                      >
                        Hôm qua
                      </Button>
                      <Button
                        onClick={() => setSelectedPrintDate(dayjs())}
                        className={`flex-1 sm:flex-initial ${selectedPrintDate.isSame(dayjs(), 'day') ? 'font-bold text-blue-700 border-blue-400 bg-blue-50' : ''}`}
                      >
                        Hôm nay
                      </Button>
                      <Button
                        onClick={() => setSelectedPrintDate((prev) => prev.add(1, 'day'))}
                        className="flex-1 sm:flex-initial"
                      >
                        Ngày mai <RightOutlined />
                      </Button>
                    </Button.Group>
                    <DatePicker
                      size="middle"
                      value={selectedPrintDate}
                      onChange={(d) => d && setSelectedPrintDate(d)}
                      format="DD/MM/YYYY"
                      placeholder="Chọn ngày"
                      className="w-full sm:w-32"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Thông tin phạm vi đang xem */}
            <div className="text-xs text-slate-600 flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-[#003366]">Đang hiển thị:</span>
                <Tag color="blue" className="font-medium text-xs">
                  {printTitleInfo.subTitle}
                </Tag>
                <span className="text-gray-300">|</span>
                <span>Mẫu: <b className="text-blue-800">{printLayoutType === 'classic' ? 'Kiểu cổ điển' : 'Kiểu dọc'}</b></span>
                <span className="text-gray-300">|</span>
                <span>Tổng cộng: <b className="text-slate-800">{printSchedules.length}</b> lịch công tác đã duyệt</span>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="small"
                  type={printLayoutType === 'vertical' ? 'primary' : 'default'}
                  onClick={() => setPrintLayoutType('vertical')}
                  className="text-xs"
                >
                  Kiểu dọc
                </Button>
                <Button
                  size="small"
                  type={printLayoutType === 'classic' ? 'primary' : 'default'}
                  onClick={() => setPrintLayoutType('classic')}
                  className="text-xs"
                >
                  Kiểu cổ điển
                </Button>
              </div>
            </div>
          </div>

          {/* Gợi ý cuộn ngang cho thiết bị màn hình nhỏ */}
          <div className="block lg:hidden text-[11px] text-amber-700 bg-amber-50 px-3 py-1.5 rounded border border-amber-200 text-center">
            👉 Vuốt ngang bảng để xem đầy đủ các cột nội dung, thành phần, địa điểm
          </div>

          {/* 1. MẪU IN KIỂU CỔ ĐIỂN DẠNG LƯỚI TUẦN (Classic Weekly Layout) */}
          <div
            className="w-full overflow-x-auto rounded-lg border border-slate-200 bg-white"
            style={{ WebkitOverflowScrolling: 'touch', display: printLayoutType === 'classic' ? 'block' : 'none' }}
          >
            <div
              id="work-schedule-classic-print-content"
              style={{
                width: '100%',
                maxWidth: '750px',
                margin: '0 auto',
                WebkitFontSmoothing: 'antialiased',
                MozOsxFontSmoothing: 'grayscale',
                textRendering: 'optimizeLegibility',
                padding: '10px 12px',
                backgroundColor: '#ffffff',
                boxSizing: 'border-box',
              }}
              className="text-slate-900"
            >
            {/* Header cơ quan nhà trường chuẩn văn bản */}
            <div className="text-center mb-2" style={{ marginBottom: '8px' }}>
              <div className="font-bold text-xs sm:text-sm uppercase tracking-wider text-gray-800">
                ỦY BAN NHÂN DÂN THÀNH PHỐ HỒ CHÍ MINH
              </div>
              <div className="font-bold text-sm sm:text-base uppercase text-[#003366] mt-0.5" style={{ fontSize: '14.5px', fontWeight: 'bold', color: '#003366', marginTop: '2px', lineHeight: '1.4', paddingBottom: '2px' }}>
                TRƯỜNG CAO ĐẲNG BÁCH KHOA NAM SÀI GÒN
              </div>
              <div className="w-32 h-[1.5px] bg-[#003366] mx-auto" style={{ width: '130px', height: '1.5px', backgroundColor: '#003366', margin: '7px auto 6px auto' }}></div>
              <h2 className="text-base sm:text-lg font-bold uppercase mt-1 mb-0.5 text-slate-800 tracking-wide">
                LỊCH CÔNG TÁC NHÀ TRƯỜNG
              </h2>
              <p className="text-xs text-slate-600 italic mt-0.5">
                {printTitleInfo.subTitle}
              </p>
              <p className="text-[10px] text-gray-500 italic mt-0.5">
                Thời gian xuất: {dayjs().format('DD/MM/YYYY HH:mm')}
              </p>
            </div>

            {printLoading ? (
              <div className="py-12 text-center">
                <Spin tip="Đang tải dữ liệu lịch công tác..." />
              </div>
            ) : (
              <div className="w-full max-w-[750px] mx-auto bg-white" style={{ boxSizing: 'border-box' }}>
                <table className="w-full classic-grid-table border-collapse border-2 border-black text-slate-900" style={{ tableLayout: 'fixed', width: '100%', maxWidth: '750px' }}>
                  <colgroup>
                    <col style={{ width: '50%' }} />
                    <col style={{ width: '50%' }} />
                  </colgroup>
                  <tbody>
                    {/* HÀNG 1: Thứ 2 & Thứ 5 */}
                    <tr className="classic-row avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                      {/* Thứ Hai */}
                      <td className="border border-black p-2 align-top min-h-[140px]">
                        <div
                          className="classic-day-header font-bold text-[13px] text-black font-sans"
                          style={{
                            paddingBottom: '6px',
                            marginBottom: '6px',
                            lineHeight: '1.4',
                            borderBottom: '1.5px solid #000',
                            display: 'block',
                          }}
                        >
                          {classicWeekDays[0]?.headerLabel}
                        </div>
                        <div className="space-y-1">
                          {classicWeekDays[0]?.items?.length === 0 ? (
                            <div className="text-xs text-gray-500 italic py-0.5">Chưa có lịch công tác</div>
                          ) : (
                            classicWeekDays[0]?.items?.map((item, idx) => {
                              const isAllDay = !item.startTime;
                              const timeStr = item.startTime && item.endTime ? `${item.startTime} - ${item.endTime}` : item.startTime ? `${item.startTime}` : '';
                              return (
                                <div key={item._id || idx} className="classic-event-item p-1 mb-1 rounded bg-slate-50/70 border border-slate-200">
                                  {/* Dòng 1: Giờ & Nội dung công tác */}
                                  <div className="flex items-start gap-1 text-[11px] leading-snug">
                                    <span
                                      className={`w-2 h-2 mt-1 shrink-0 rounded-full ${
                                        isAllDay ? 'bg-slate-400' : 'bg-[#003366]'
                                      }`}
                                    />
                                    <div>
                                      {timeStr && <span className="font-bold text-[#003366] mr-1">{timeStr}:</span>}
                                      <span className="font-semibold text-slate-900">{item.content}</span>
                                    </div>
                                  </div>
                                  {/* Dòng 2: Chi tiết Chủ trì, Thành phần, Địa điểm, Ghi chú */}
                                  <div className="pl-3 mt-0.5 text-[10px] space-y-0.5 text-slate-600">
                                    {item.host && (
                                      <div><span className="font-semibold text-purple-900">Chủ trì:</span> {item.host}</div>
                                    )}
                                    {item.participants && (
                                      <div><span className="font-semibold text-slate-700">Thành phần:</span> {item.participants}</div>
                                    )}
                                    {item.location && (
                                      <div><span className="font-semibold text-slate-700">Địa điểm:</span> {item.location}</div>
                                    )}
                                    {item.notes && (
                                      <div className="italic text-gray-500"><span className="font-semibold not-italic text-gray-600">Ghi chú:</span> {item.notes}</div>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </td>

                      {/* Thứ Năm */}
                      <td className="border border-black p-2 align-top min-h-[140px]">
                        <div
                          className="classic-day-header font-bold text-[13px] text-black font-sans"
                          style={{
                            paddingBottom: '6px',
                            marginBottom: '6px',
                            lineHeight: '1.4',
                            borderBottom: '1.5px solid #000',
                            display: 'block',
                          }}
                        >
                          {classicWeekDays[3]?.headerLabel}
                        </div>
                        <div className="space-y-1">
                          {classicWeekDays[3]?.items?.length === 0 ? (
                            <div className="text-xs text-gray-500 italic py-0.5">Chưa có lịch công tác</div>
                          ) : (
                            classicWeekDays[3]?.items?.map((item, idx) => {
                              const isAllDay = !item.startTime;
                              const timeStr = item.startTime && item.endTime ? `${item.startTime} - ${item.endTime}` : item.startTime ? `${item.startTime}` : '';
                              return (
                                <div key={item._id || idx} className="classic-event-item p-1 mb-1 rounded bg-slate-50/70 border border-slate-200">
                                  {/* Dòng 1: Giờ & Nội dung công tác */}
                                  <div className="flex items-start gap-1 text-[11px] leading-snug">
                                    <span
                                      className={`w-2 h-2 mt-1 shrink-0 rounded-full ${
                                        isAllDay ? 'bg-slate-400' : 'bg-[#003366]'
                                      }`}
                                    />
                                    <div>
                                      {timeStr && <span className="font-bold text-[#003366] mr-1">{timeStr}:</span>}
                                      <span className="font-semibold text-slate-900">{item.content}</span>
                                    </div>
                                  </div>
                                  {/* Dòng 2: Chi tiết Chủ trì, Thành phần, Địa điểm, Ghi chú */}
                                  <div className="pl-3 mt-0.5 text-[10px] space-y-0.5 text-slate-600">
                                    {item.host && (
                                      <div><span className="font-semibold text-purple-900">Chủ trì:</span> {item.host}</div>
                                    )}
                                    {item.participants && (
                                      <div><span className="font-semibold text-slate-700">Thành phần:</span> {item.participants}</div>
                                    )}
                                    {item.location && (
                                      <div><span className="font-semibold text-slate-700">Địa điểm:</span> {item.location}</div>
                                    )}
                                    {item.notes && (
                                      <div className="italic text-gray-500"><span className="font-semibold not-italic text-gray-600">Ghi chú:</span> {item.notes}</div>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* HÀNG 2: Thứ 3 & Thứ 6 */}
                    <tr className="classic-row avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                      {/* Thứ Ba */}
                      <td className="border border-black p-2 align-top min-h-[140px]">
                        <div
                          className="classic-day-header font-bold text-[13px] text-black font-sans"
                          style={{
                            paddingBottom: '6px',
                            marginBottom: '6px',
                            lineHeight: '1.4',
                            borderBottom: '1.5px solid #000',
                            display: 'block',
                          }}
                        >
                          {classicWeekDays[1]?.headerLabel}
                        </div>
                        <div className="space-y-1">
                          {classicWeekDays[1]?.items?.length === 0 ? (
                            <div className="text-xs text-gray-500 italic py-0.5">Chưa có lịch công tác</div>
                          ) : (
                            classicWeekDays[1]?.items?.map((item, idx) => {
                              const isAllDay = !item.startTime;
                              const timeStr = item.startTime && item.endTime ? `${item.startTime} - ${item.endTime}` : item.startTime ? `${item.startTime}` : '';
                              return (
                                <div key={item._id || idx} className="classic-event-item p-1 mb-1 rounded bg-slate-50/70 border border-slate-200">
                                  {/* Dòng 1: Giờ & Nội dung công tác */}
                                  <div className="flex items-start gap-1 text-[11px] leading-snug">
                                    <span
                                      className={`w-2 h-2 mt-1 shrink-0 rounded-full ${
                                        isAllDay ? 'bg-slate-400' : 'bg-[#003366]'
                                      }`}
                                    />
                                    <div>
                                      {timeStr && <span className="font-bold text-[#003366] mr-1">{timeStr}:</span>}
                                      <span className="font-semibold text-slate-900">{item.content}</span>
                                    </div>
                                  </div>
                                  {/* Dòng 2: Chi tiết Chủ trì, Thành phần, Địa điểm, Ghi chú */}
                                  <div className="pl-3 mt-0.5 text-[10px] space-y-0.5 text-slate-600">
                                    {item.host && (
                                      <div><span className="font-semibold text-purple-900">Chủ trì:</span> {item.host}</div>
                                    )}
                                    {item.participants && (
                                      <div><span className="font-semibold text-slate-700">Thành phần:</span> {item.participants}</div>
                                    )}
                                    {item.location && (
                                      <div><span className="font-semibold text-slate-700">Địa điểm:</span> {item.location}</div>
                                    )}
                                    {item.notes && (
                                      <div className="italic text-gray-500"><span className="font-semibold not-italic text-gray-600">Ghi chú:</span> {item.notes}</div>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </td>

                      {/* Thứ Sáu */}
                      <td className="border border-black p-2 align-top min-h-[140px]">
                        <div
                          className="classic-day-header font-bold text-[13px] text-black font-sans"
                          style={{
                            paddingBottom: '6px',
                            marginBottom: '6px',
                            lineHeight: '1.4',
                            borderBottom: '1.5px solid #000',
                            display: 'block',
                          }}
                        >
                          {classicWeekDays[4]?.headerLabel}
                        </div>
                        <div className="space-y-1">
                          {classicWeekDays[4]?.items?.length === 0 ? (
                            <div className="text-xs text-gray-500 italic py-0.5">Chưa có lịch công tác</div>
                          ) : (
                            classicWeekDays[4]?.items?.map((item, idx) => {
                              const isAllDay = !item.startTime;
                              const timeStr = item.startTime && item.endTime ? `${item.startTime} - ${item.endTime}` : item.startTime ? `${item.startTime}` : '';
                              return (
                                <div key={item._id || idx} className="classic-event-item p-1 mb-1 rounded bg-slate-50/70 border border-slate-200">
                                  {/* Dòng 1: Giờ & Nội dung công tác */}
                                  <div className="flex items-start gap-1 text-[11px] leading-snug">
                                    <span
                                      className={`w-2 h-2 mt-1 shrink-0 rounded-full ${
                                        isAllDay ? 'bg-slate-400' : 'bg-[#003366]'
                                      }`}
                                    />
                                    <div>
                                      {timeStr && <span className="font-bold text-[#003366] mr-1">{timeStr}:</span>}
                                      <span className="font-semibold text-slate-900">{item.content}</span>
                                    </div>
                                  </div>
                                  {/* Dòng 2: Chi tiết Chủ trì, Thành phần, Địa điểm, Ghi chú */}
                                  <div className="pl-3 mt-0.5 text-[10px] space-y-0.5 text-slate-600">
                                    {item.host && (
                                      <div><span className="font-semibold text-purple-900">Chủ trì:</span> {item.host}</div>
                                    )}
                                    {item.participants && (
                                      <div><span className="font-semibold text-slate-700">Thành phần:</span> {item.participants}</div>
                                    )}
                                    {item.location && (
                                      <div><span className="font-semibold text-slate-700">Địa điểm:</span> {item.location}</div>
                                    )}
                                    {item.notes && (
                                      <div className="italic text-gray-500"><span className="font-semibold not-italic text-gray-600">Ghi chú:</span> {item.notes}</div>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* HÀNG 3: Thứ 4 & Thứ 7 / Chủ Nhật */}
                    <tr className="classic-row avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                      {/* Thứ Tư */}
                      <td className="border border-black p-2 align-top min-h-[140px]">
                        <div
                          className="classic-day-header font-bold text-[13px] text-black font-sans"
                          style={{
                            paddingBottom: '6px',
                            marginBottom: '6px',
                            lineHeight: '1.4',
                            borderBottom: '1.5px solid #000',
                            display: 'block',
                          }}
                        >
                          {classicWeekDays[2]?.headerLabel}
                        </div>
                        <div className="space-y-1">
                          {classicWeekDays[2]?.items?.length === 0 ? (
                            <div className="text-xs text-gray-500 italic py-0.5">Chưa có lịch công tác</div>
                          ) : (
                            classicWeekDays[2]?.items?.map((item, idx) => {
                              const isAllDay = !item.startTime;
                              const timeStr = item.startTime && item.endTime ? `${item.startTime} - ${item.endTime}` : item.startTime ? `${item.startTime}` : '';
                              return (
                                <div key={item._id || idx} className="classic-event-item p-1 mb-1 rounded bg-slate-50/70 border border-slate-200">
                                  {/* Dòng 1: Giờ & Nội dung công tác */}
                                  <div className="flex items-start gap-1 text-[11px] leading-snug">
                                    <span
                                      className={`w-2 h-2 mt-1 shrink-0 rounded-full ${
                                        isAllDay ? 'bg-slate-400' : 'bg-[#003366]'
                                      }`}
                                    />
                                    <div>
                                      {timeStr && <span className="font-bold text-[#003366] mr-1">{timeStr}:</span>}
                                      <span className="font-semibold text-slate-900">{item.content}</span>
                                    </div>
                                  </div>
                                  {/* Dòng 2: Chi tiết Chủ trì, Thành phần, Địa điểm, Ghi chú */}
                                  <div className="pl-3 mt-0.5 text-[10px] space-y-0.5 text-slate-600">
                                    {item.host && (
                                      <div><span className="font-semibold text-purple-900">Chủ trì:</span> {item.host}</div>
                                    )}
                                    {item.participants && (
                                      <div><span className="font-semibold text-slate-700">Thành phần:</span> {item.participants}</div>
                                    )}
                                    {item.location && (
                                      <div><span className="font-semibold text-slate-700">Địa điểm:</span> {item.location}</div>
                                    )}
                                    {item.notes && (
                                      <div className="italic text-gray-500"><span className="font-semibold not-italic text-gray-600">Ghi chú:</span> {item.notes}</div>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </td>

                      {/* Cột phải: Chia Thứ Bảy (trên) & Chủ Nhật (dưới) */}
                      <td className="border border-black p-0 align-top min-h-[140px]">
                        {/* Thứ Bảy */}
                        <div className="p-2 border-b border-black min-h-[70px]">
                          <div
                            className="classic-day-header font-bold text-[13px] text-black font-sans"
                            style={{
                              paddingBottom: '6px',
                              marginBottom: '6px',
                              lineHeight: '1.4',
                              borderBottom: '1.5px solid #000',
                              display: 'block',
                            }}
                          >
                            {classicWeekDays[5]?.headerLabel}
                          </div>
                          <div className="space-y-1">
                            {classicWeekDays[5]?.items?.length === 0 ? (
                              <div className="text-xs text-gray-500 italic py-0.5">Chưa có lịch công tác</div>
                            ) : (
                              classicWeekDays[5]?.items?.map((item, idx) => {
                                const isAllDay = !item.startTime;
                                const timeStr = item.startTime && item.endTime ? `${item.startTime} - ${item.endTime}` : item.startTime ? `${item.startTime}` : '';
                                return (
                                  <div key={item._id || idx} className="classic-event-item p-1 mb-1 rounded bg-slate-50/70 border border-slate-200">
                                    <div className="flex items-start gap-1 text-[11px] leading-snug">
                                      <span
                                        className={`w-2 h-2 mt-1 shrink-0 rounded-full ${
                                          isAllDay ? 'bg-slate-400' : 'bg-[#003366]'
                                        }`}
                                      />
                                      <div>
                                        {timeStr && <span className="font-bold text-[#003366] mr-1">{timeStr}:</span>}
                                        <span className="font-semibold text-slate-900">{item.content}</span>
                                      </div>
                                    </div>
                                    <div className="pl-3 mt-0.5 text-[10px] space-y-0.5 text-slate-600">
                                      {item.host && (
                                        <div><span className="font-semibold text-purple-900">Chủ trì:</span> {item.host}</div>
                                      )}
                                      {item.participants && (
                                        <div><span className="font-semibold text-slate-700">Thành phần:</span> {item.participants}</div>
                                      )}
                                      {item.location && (
                                        <div><span className="font-semibold text-slate-700">Địa điểm:</span> {item.location}</div>
                                      )}
                                      {item.notes && (
                                        <div className="italic text-gray-500"><span className="font-semibold not-italic text-gray-600">Ghi chú:</span> {item.notes}</div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>

                        {/* Chủ Nhật */}
                        <div className="p-2 min-h-[70px]">
                          <div
                            className="classic-day-header font-bold text-[13px] text-black font-sans"
                            style={{
                              paddingBottom: '6px',
                              marginBottom: '6px',
                              lineHeight: '1.4',
                              borderBottom: '1.5px solid #000',
                              display: 'block',
                            }}
                          >
                            {classicWeekDays[6]?.headerLabel}
                          </div>
                          <div className="space-y-1">
                            {classicWeekDays[6]?.items?.length === 0 ? (
                              <div className="text-xs text-gray-500 italic py-0.5">Chưa có lịch công tác</div>
                            ) : (
                              classicWeekDays[6]?.items?.map((item, idx) => {
                                const isAllDay = !item.startTime;
                                const timeStr = item.startTime && item.endTime ? `${item.startTime} - ${item.endTime}` : item.startTime ? `${item.startTime}` : '';
                                return (
                                  <div key={item._id || idx} className="classic-event-item p-1 mb-1 rounded bg-slate-50/70 border border-slate-200">
                                    <div className="flex items-start gap-1 text-[11px] leading-snug">
                                      <span
                                        className={`w-2 h-2 mt-1 shrink-0 rounded-full ${
                                          isAllDay ? 'bg-slate-400' : 'bg-[#003366]'
                                        }`}
                                      />
                                      <div>
                                        {timeStr && <span className="font-bold text-[#003366] mr-1">{timeStr}:</span>}
                                        <span className="font-semibold text-slate-900">{item.content}</span>
                                      </div>
                                    </div>
                                    <div className="pl-3 mt-0.5 text-[10px] space-y-0.5 text-slate-600">
                                      {item.host && (
                                        <div><span className="font-semibold text-purple-900">Chủ trì:</span> {item.host}</div>
                                      )}
                                      {item.participants && (
                                        <div><span className="font-semibold text-slate-700">Thành phần:</span> {item.participants}</div>
                                      )}
                                      {item.location && (
                                        <div><span className="font-semibold text-slate-700">Địa điểm:</span> {item.location}</div>
                                      )}
                                      {item.notes && (
                                        <div className="italic text-gray-500"><span className="font-semibold not-italic text-gray-600">Ghi chú:</span> {item.notes}</div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Chân trang: Góc trái có QR Code xem/tải lịch, góc phải ký tên (căn đỉnh bằng nhau) */}
                <div
                  className="mt-3 flex items-start justify-between avoid-break"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    width: '100%',
                    marginTop: '12px',
                    breakInside: 'avoid',
                    pageBreakInside: 'avoid',
                  }}
                >
                  {/* Mã QR góc dưới bên trái nhỏ gọn, thanh lịch */}
                  <div
                    className="flex items-center gap-2 p-1 bg-slate-50 border border-slate-300 rounded avoid-break group relative"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '4px 6px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '4px',
                      breakInside: 'avoid',
                      pageBreakInside: 'avoid',
                    }}
                  >
                    {printQrCodeUrl ? (
                      <img
                        src={printQrCodeUrl}
                        alt="QR Code Lịch Tuần"
                        className="w-10 h-10 object-contain shrink-0"
                        style={{ width: '40px', height: '40px', display: 'block', objectFit: 'contain' }}
                      />
                    ) : (
                      <div
                        className="w-10 h-10 bg-gray-200 animate-pulse rounded shrink-0"
                        style={{ width: '40px', height: '40px' }}
                      />
                    )}
                    <div className="text-[9.5px] leading-tight text-slate-700" style={{ fontSize: '9.5px', lineHeight: '1.25' }}>
                      <div className="font-bold text-slate-900 uppercase" style={{ fontWeight: 'bold', color: '#0f172a' }}>
                        Quét mã QR
                      </div>
                      <div className="text-gray-500" style={{ color: '#64748b', fontSize: '9px', marginTop: '1px' }}>
                        Xem & tải lịch tuần
                      </div>
                    </div>
                    {/* Nút sao chép liên kết mã QR (không hiển thị khi in) */}
                    <Tooltip title="Sao chép liên kết xem lịch (link mã QR)">
                      <Button
                        type="text"
                        size="small"
                        icon={<CopyOutlined className="text-blue-600 text-xs" />}
                        onClick={handleCopyQrLink}
                        className="print:hidden ml-1 p-1 h-6 w-6 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded transition-colors shadow-2xs"
                      />
                    </Tooltip>
                  </div>

                  {/* Ký tên chuẩn văn bản - cao bằng mã QR (bắt đầu cùng hàng trên đỉnh) */}
                  <div
                    className="w-64 text-xs text-center avoid-break"
                    style={{
                      width: '260px',
                      textAlign: 'center',
                      fontSize: '11px',
                      lineHeight: '1.3',
                      breakInside: 'avoid',
                      pageBreakInside: 'avoid',
                    }}
                  >
                    <div className="italic text-gray-500" style={{ fontStyle: 'italic', color: '#64748b' }}>
                      TP. Hồ Chí Minh, ngày ... tháng ... năm {dayjs().format('YYYY')}
                    </div>
                    <div className="font-bold uppercase text-slate-800 mt-1" style={{ fontWeight: 'bold', color: '#1e293b', marginTop: '3px' }}>
                      HIỆU TRƯỞNG
                    </div>
                    <div className="italic text-gray-400 text-[11px] mt-0.5" style={{ fontStyle: 'italic', color: '#94a3b8', fontSize: '10.5px', marginTop: '2px' }}>
                      (Ký, đóng dấu)
                    </div>
                    <div className="h-10" style={{ height: '40px' }}></div>
                  </div>
                </div>
              </div>
            )}
            </div>
          </div>

          {/* Vùng xem trước & nội dung in - Kiểu dọc */}
          <div
            className="w-full overflow-x-auto rounded-lg border border-slate-200 bg-white"
            style={{ WebkitOverflowScrolling: 'touch', display: printLayoutType === 'vertical' ? 'block' : 'none' }}
          >
            <div
              id="work-schedule-print-content"
              style={{
                width: '100%',
                maxWidth: '1060px',
                margin: '0 auto',
                WebkitFontSmoothing: 'antialiased',
                MozOsxFontSmoothing: 'grayscale',
                textRendering: 'optimizeLegibility',
                padding: '12px 14px',
                backgroundColor: '#ffffff',
                boxSizing: 'border-box',
              }}
              className="text-slate-900"
            >
            <div className="text-center mb-2" style={{ marginBottom: '8px' }}>
              <div className="font-bold text-xs uppercase tracking-wider text-gray-800" style={{ fontSize: '12px', fontWeight: 'bold' }}>
                ỦY BAN NHÂN DÂN THÀNH PHỐ HỒ CHÍ MINH
              </div>
              <div className="font-bold text-sm uppercase text-[#003366] mt-0.5" style={{ fontSize: '14.5px', fontWeight: 'bold', color: '#003366', marginTop: '2px', lineHeight: '1.4', paddingBottom: '2px' }}>
                TRƯỜNG CAO ĐẲNG BÁCH KHOA NAM SÀI GÒN
              </div>
              <div className="w-32 h-[1.5px] bg-[#003366] mx-auto" style={{ width: '130px', height: '1.5px', backgroundColor: '#003366', margin: '7px auto 6px auto' }}></div>
              <h2 className="text-base font-bold uppercase mt-1 mb-0.5 text-[#003366] tracking-wide" style={{ fontSize: '17px', fontWeight: 'bold', color: '#003366', margin: '4px 0 2px 0' }}>
                LỊCH CÔNG TÁC NHÀ TRƯỜNG
              </h2>
              <p className="text-xs text-slate-600 italic mt-0.5" style={{ fontSize: '11.5px', fontStyle: 'italic', color: '#475569', margin: '2px 0 0 0' }}>
                {printTitleInfo.subTitle}
              </p>
              <p className="text-[10px] text-gray-500 italic mt-0.5" style={{ fontSize: '10px', fontStyle: 'italic', color: '#64748b', margin: '2px 0 0 0' }}>
                Thời gian xuất: {dayjs().format('DD/MM/YYYY HH:mm')}
              </p>
            </div>

            {printLoading ? (
              <div className="py-12 text-center">
                <Spin tip="Đang tải dữ liệu lịch công tác..." />
              </div>
            ) : (
              <table
                className="w-full border-collapse border border-black text-xs"
                style={{ width: '100%', maxWidth: '1060px', tableLayout: 'auto' }}
              >
                <thead>
                  <tr
                    className="text-center font-bold text-white avoid-break"
                    style={{
                      backgroundColor: '#003366',
                      color: '#ffffff',
                      breakInside: 'avoid',
                      pageBreakInside: 'avoid',
                    }}
                  >
                    <th className="border border-black p-2 w-28" style={{ backgroundColor: '#003366', color: '#ffffff', padding: '6px 4px', width: '110px' }}>Thứ, Ngày</th>
                    <th className="border border-black p-2 w-28" style={{ backgroundColor: '#003366', color: '#ffffff', padding: '6px 4px', width: '100px' }}>Thời gian</th>
                    <th className="border border-black p-2 min-w-[260px]" style={{ backgroundColor: '#003366', color: '#ffffff', padding: '6px 8px' }}>Nội dung công tác</th>
                    <th className="border border-black p-2 w-44" style={{ backgroundColor: '#003366', color: '#ffffff', padding: '6px 6px', width: '170px' }}>Thành phần</th>
                    <th className="border border-black p-2 w-40" style={{ backgroundColor: '#003366', color: '#ffffff', padding: '6px 6px', width: '160px' }}>Địa điểm</th>
                    <th className="border border-black p-2 w-32" style={{ backgroundColor: '#003366', color: '#ffffff', padding: '6px 4px', width: '135px' }}>Ghi chú</th>
                  </tr>
                </thead>
                {groupedPrintSchedules.length === 0 ? (
                  <tbody>
                    <tr>
                      <td colSpan={6} className="text-center p-6 text-gray-400 border border-black italic">
                        Không có lịch công tác nào trong khoảng thời gian này.
                      </td>
                    </tr>
                  </tbody>
                ) : (
                  groupedPrintSchedules.map((group) => {
                    const d = dayjs(group.dateStr);
                    const dayOfWeek = d.format('dddd');
                    const capDay = dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1);
                    const hasItems = group.items.length > 0;
                    return (
                      <tbody
                        key={group.dateStr}
                        className="schedule-day-group"
                      >
                        {!hasItems ? (
                          <tr
                            className="hover:bg-gray-50 avoid-break"
                            style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                          >
                            <td
                              className={`border border-black p-2 font-bold text-center align-top ${
                                group.isToday ? 'bg-blue-50 text-blue-900' : 'bg-gray-50 text-slate-800'
                              }`}
                              style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                            >
                              <div className="text-[13px]">{capDay}</div>
                              <div className="text-gray-600 font-normal">
                                {d.format('DD/MM/YYYY')}
                              </div>
                              {group.isToday && (
                                <span className="text-[10px] text-blue-700 font-bold block mt-0.5">
                                  [HÔM NAY]
                                </span>
                              )}
                            </td>
                            <td
                              className="border border-black p-2 text-center text-gray-400 italic align-top"
                              style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                            >
                              --
                            </td>
                            <td
                              colSpan={4}
                              className="border border-black p-2 align-top italic text-gray-400 leading-relaxed"
                              style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                            >
                              Chưa có lịch công tác
                            </td>
                          </tr>
                        ) : (
                          group.items.map((item, idx) => {
                            const isMultiDay =
                              item.startDate &&
                              item.endDate &&
                              dayjs(item.startDate).format('YYYY-MM-DD') !== dayjs(item.endDate).format('YYYY-MM-DD');

                            return (
                              <tr
                                key={item._id}
                                className="hover:bg-gray-50 avoid-break"
                                style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                              >
                                {idx === 0 && (
                                  <td
                                    rowSpan={group.items.length}
                                    className={`border border-black p-2 font-bold text-center align-top ${
                                      group.isToday ? 'bg-blue-50 text-blue-900' : 'bg-gray-50 text-slate-800'
                                    }`}
                                    style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                                  >
                                    <div className="text-[13px]">{capDay}</div>
                                    <div className="text-gray-600 font-normal">
                                      {d.format('DD/MM/YYYY')}
                                    </div>
                                    {group.isToday && (
                                      <span className="text-[10px] text-blue-700 font-bold block mt-0.5">
                                        [HÔM NAY]
                                      </span>
                                    )}
                                  </td>
                                )}
                                <td
                                  className="border border-black p-2 text-center font-semibold align-top text-slate-700"
                                  style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                                >
                                  {item.startTime && item.endTime
                                    ? `${item.startTime} - ${item.endTime}`
                                    : item.startTime
                                    ? `${item.startTime}`
                                    : 'Cả ngày'}
                                </td>
                                <td
                                  className="border border-black p-2 align-top font-medium leading-relaxed"
                                  style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                                >
                                  <div>{item.content}</div>
                                  {item.host && (
                                    <div className="text-[11px] text-purple-700 mt-1 font-semibold">
                                      <span>Chủ trì: </span>{item.host}
                                    </div>
                                  )}
                                  {isMultiDay && (
                                    <div className="text-[11px] text-blue-600 italic mt-0.5">
                                      (Diễn ra từ {dayjs(item.startDate).format('DD/MM')} đến {dayjs(item.endDate).format('DD/MM')})
                                    </div>
                                  )}
                                </td>
                                <td
                                  className="border border-black p-2 align-top leading-relaxed"
                                  style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                                >
                                  {item.participants || '--'}
                                </td>
                                <td
                                  className="border border-black p-2 align-top leading-relaxed"
                                  style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                                >
                                  {item.location || '--'}
                                </td>
                                <td
                                  className="border border-black p-2 align-top italic text-gray-500 leading-relaxed"
                                  style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                                >
                                  {item.notes || '--'}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    );
                  })
                )}
              </table>
            )}

            {/* Chân trang: Góc trái có QR Code xem/tải lịch, góc phải ký tên (căn đỉnh bằng nhau) */}
            <div
              className="mt-4 flex items-start justify-between avoid-break"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                width: '100%',
                marginTop: '16px',
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              {/* Mã QR góc dưới bên trái nhỏ gọn, thanh lịch */}
              <div
                className="flex items-center gap-2 p-1 bg-slate-50 border border-slate-300 rounded avoid-break group relative"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '4px 6px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '4px',
                  breakInside: 'avoid',
                  pageBreakInside: 'avoid',
                }}
              >
                {printQrCodeUrl ? (
                  <img
                    src={printQrCodeUrl}
                    alt="QR Code Lịch Tuần"
                    className="w-10 h-10 object-contain shrink-0"
                    style={{ width: '40px', height: '40px', display: 'block', objectFit: 'contain' }}
                  />
                ) : (
                  <div
                    className="w-10 h-10 bg-gray-200 animate-pulse rounded shrink-0"
                    style={{ width: '40px', height: '40px' }}
                  />
                )}
                <div className="text-[9.5px] leading-tight text-slate-700" style={{ fontSize: '9.5px', lineHeight: '1.25' }}>
                  <div className="font-bold text-slate-900 uppercase" style={{ fontWeight: 'bold', color: '#0f172a' }}>
                    Quét mã QR
                  </div>
                  <div className="text-gray-500" style={{ color: '#64748b', fontSize: '9px', marginTop: '1px' }}>
                    Xem & tải lịch tuần
                  </div>
                </div>
                {/* Nút sao chép liên kết mã QR (không hiển thị khi in) */}
                <Tooltip title="Sao chép liên kết xem lịch (link mã QR)">
                  <Button
                    type="text"
                    size="small"
                    icon={<CopyOutlined className="text-blue-600 text-xs" />}
                    onClick={handleCopyQrLink}
                    className="print:hidden ml-1 p-1 h-6 w-6 flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded transition-colors shadow-2xs"
                  />
                </Tooltip>
              </div>

              {/* Ký tên chuẩn văn bản - cao bằng mã QR (bắt đầu cùng hàng trên đỉnh) */}
              <div
                className="w-64 text-xs text-center avoid-break"
                style={{
                  width: '260px',
                  textAlign: 'center',
                  fontSize: '11px',
                  lineHeight: '1.3',
                  breakInside: 'avoid',
                  pageBreakInside: 'avoid',
                }}
              >
                <div className="italic text-gray-500" style={{ fontStyle: 'italic', color: '#64748b' }}>
                  TP. Hồ Chí Minh, ngày ... tháng ... năm {dayjs().format('YYYY')}
                </div>
                <div className="font-bold uppercase text-slate-800 mt-1" style={{ fontWeight: 'bold', color: '#1e293b', marginTop: '3px' }}>
                  HIỆU TRƯỞNG
                </div>
                <div className="italic text-gray-400 text-[11px] mt-0.5" style={{ fontStyle: 'italic', color: '#94a3b8', fontSize: '10.5px', marginTop: '2px' }}>
                  (Ký, đóng dấu)
                </div>
                <div className="h-12" style={{ height: '48px' }}></div>
              </div>
            </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal Import Lịch Công Tác từ Excel */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-slate-800">
            <UploadOutlined className="text-emerald-600 text-lg" />
            <span className="font-bold text-base sm:text-lg">Import Lịch Công Tác Từ Excel</span>
          </div>
        }
        open={importModalVisible}
        onCancel={() => {
          if (!importing) {
            setImportModalVisible(false);
            setImportFile(null);
          }
        }}
        footer={[
          <Button
            key="cancel"
            onClick={() => {
              setImportModalVisible(false);
              setImportFile(null);
            }}
            disabled={importing}
          >
            Đóng
          </Button>,
          <Button
            key="import"
            type="primary"
            icon={<FileDoneOutlined />}
            loading={importing}
            onClick={handleExecuteImport}
            className="bg-emerald-600 hover:bg-emerald-700 font-medium"
          >
            Tiến hành Import
          </Button>,
        ]}
        width={600}
        destroyOnClose
      >
        <div className="space-y-4 py-2">
          {/* Hướng dẫn & Tải file mẫu */}
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-bold text-emerald-900 text-sm">
                  1. Tải về file mẫu Excel chuẩn
                </h4>
                <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                  Vui lòng tải file mẫu và điền thông tin lịch công tác theo đúng các cột quy định (Ngày, Giờ, Nội dung, Thành phần, Địa điểm, Chủ trì, Ghi chú).
                </p>
              </div>
              <Button
                icon={<DownloadOutlined />}
                onClick={handleDownloadTemplate}
                className="border-emerald-600 text-emerald-700 hover:bg-emerald-100 font-semibold text-xs shrink-0"
              >
                Tải file mẫu (.xlsx)
              </Button>
            </div>
          </div>

          {/* Chọn file import */}
          <div className="space-y-2">
            <label className="font-semibold text-xs sm:text-sm text-slate-700 block">
              2. Chọn file Excel (.xlsx) đã điền thông tin:
            </label>
            <div className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-xl p-6 text-center bg-slate-50/50 transition-colors">
              <input
                type="file"
                id="work-schedule-excel-file"
                accept=".xlsx, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    if (!file.name.endsWith('.xlsx')) {
                      message.error('Vui lòng chọn file định dạng .xlsx');
                      return;
                    }
                    setImportFile(file);
                  }
                }}
                className="hidden"
              />
              <label htmlFor="work-schedule-excel-file" className="cursor-pointer block">
                <FileExcelOutlined className="text-4xl text-emerald-600 mb-2" />
                <div className="text-xs sm:text-sm font-medium text-slate-700">
                  {importFile ? (
                    <span className="text-emerald-700 font-bold">{importFile.name} ({(importFile.size / 1024).toFixed(1)} KB)</span>
                  ) : (
                    <span>Nhấp vào đây để chọn tệp tin Excel (.xlsx)</span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Chỉ hỗ trợ tệp Microsoft Excel (.xlsx) tối đa 10MB
                </p>
              </label>
            </div>
          </div>

          {/* Ghi chú */}
          <div className="text-[11px] text-slate-500 bg-slate-100 p-3 rounded-lg space-y-1">
            <div className="font-semibold text-slate-700">Lưu ý khi nhập liệu:</div>
            <div>• Cột <b>Ngày</b> định dạng <code>DD/MM/YYYY</code> (ví dụ: 20/09/2026).</div>
            <div>• Cột <b>Giờ</b> định dạng <code>HH:mm</code> (ví dụ: 08:00, 14:30).</div>
            <div>• Cột <b>Nội dung công tác</b> là bắt buộc.</div>
            <div>• Các lịch sau khi import sẽ được tự động đưa vào danh sách lịch chính thức của nhà trường.</div>
          </div>
        </div>
      </Modal>

      {/* Modal Quản lý Mẫu Lịch Công Tác Lặp Lại Định Kỳ */}
      {(canDirectAdd || isCapTruong || isCapPho) && (
        <RecurringWorkSchedulesModal
          open={recurringModalVisible}
          onCancel={() => setRecurringModalVisible(false)}
          onSuccess={() => loadData()}
        />
      )}
    </div>
  );
};

export default WorkSchedulePage;
