import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Card,
  Table,
  Button,
  Tag,
  Space,
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  InputNumber,
  message,
  Popconfirm,
  Tooltip,
  Typography,
  Row,
  Col,
  Statistic,
  Upload,
  Divider,
  Timeline,
  Drawer,
  AutoComplete,
  Progress,
  Badge,
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ReloadOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  DownloadOutlined,
  FileDoneOutlined,
  AuditOutlined,
  PaperClipOutlined,
  UploadOutlined,
  FileExcelOutlined,
  InboxOutlined,
  EyeOutlined,
  SendOutlined,
  HistoryOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  SearchOutlined,
  BellOutlined,
  MailOutlined,
  ScheduleOutlined,
  LinkOutlined,
  DownOutlined,
  UpOutlined,
  RightOutlined,
  BarChartOutlined,
  PieChartOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import Cookies from 'js-cookie';
import { jwtDecode } from 'jwt-decode';
import * as XLSX from 'xlsx';
import {
  getQuarterlyPlanMetadata,
  getQuarterlyPlans,
  createQuarterlyPlan,
  updateQuarterlyPlan,
  deleteQuarterlyPlan,
  getQuarterlyPlanDetail,
  createPlanItem,
  updatePlanItem,
  deletePlanItem,
  deleteMultiplePlanItems,
  importPlanItems,
  triggerPlanRemindersApi,
} from '../../api/quarterlyPlanApi';
import { getQuarterlyTaskGroups } from '../../api/quarterlyTaskGroupApi';
import { uploadRecordFiles } from '../../api/onlineRecordApi';
import { getUserInfo } from '../../api/auth';

const { Title, Text } = Typography;
const { TextArea } = Input;
const { Option } = Select;

// Danh mục Kết quả đầu ra / Sản phẩm chuẩn (Phụ lục 3)
const OUTPUT_RESULT_OPTIONS = [
  'Văn bản / Tài liệu',
  'Báo cáo tổng hợp',
  'Quyết định',
  'Kế hoạch',
  'Thông báo',
  'Công văn',
  'Phần mềm ứng dụng',
  'Tờ trình',
  'Biên bản',
  'Hội nghị / Hội thảo',
  'Kết quả kiểm tra / Giám sát',
  'Khác',
];

// Danh sách các nhóm nhiệm vụ mặc định theo chuẩn nhà trường
const DEFAULT_TASK_GROUPS = [
  'I. CÔNG TÁC CHÍNH TRỊ - TƯ TƯỞNG',
  'II. CÔNG TÁC QUẢN LÝ CHIẾN LƯỢC',
  'III. QUẢN LÝ CHUYÊN MÔN',
  'IV. QUẢN LÝ TÀI LỰC',
  'V. QUẢN LÝ VẬT LỰC',
  'VI. QUẢN LÝ HỌC SINH SINH VIÊN',
  'VII. QUẢN LÝ NHÂN LỰC',
  'VIII. HOẠT ĐỘNG ĐOÀN THỂ',
];

// Định nghĩa màu sắc và nhãn theo quy tắc nhận xét tự động
const REMARK_STATUS_MAP = {
  EARLY: {
    color: 'warning',
    bg: '#fff7ed',
    border: '#fed7aa',
    textColor: '#c2410c',
    label: 'Trước hạn',
    icon: <CheckCircleOutlined />,
  },
  ON_TIME: {
    color: 'success',
    bg: '#f6ffed',
    border: '#b7eb8f',
    textColor: '#389e0d',
    label: 'Đúng hạn',
    icon: <CheckCircleOutlined />,
  },
  IN_PROGRESS: {
    color: 'processing',
    bg: '#e6f4ff',
    border: '#91caff',
    textColor: '#0958d9',
    label: 'Đang làm',
    icon: <ClockCircleOutlined />,
  },
  LATE: {
    color: 'warning',
    bg: '#fffbe6',
    border: '#ffe58f',
    textColor: '#d46b08',
    label: 'Trễ hạn',
    icon: <ExclamationCircleOutlined />,
  },
  OVERDUE: {
    color: 'error',
    bg: '#fff2f0',
    border: '#ffccc7',
    textColor: '#cf1322',
    label: 'Quá hạn',
    icon: <ExclamationCircleOutlined />,
  },
  NOT_STARTED: {
    color: 'default',
    bg: '#fafafa',
    border: '#d9d9d9',
    textColor: '#595959',
    label: 'Chưa làm',
    icon: <ClockCircleOutlined />,
  },
};

// Lựa chọn trạng thái công việc
const STATUS_OPTIONS = [
  { value: 'NOT_STARTED', label: 'Chưa làm', color: 'default', border: 'border-slate-300' },
  { value: 'IN_PROGRESS', label: 'Đang thực hiện', color: 'processing', border: 'border-blue-400' },
  { value: 'COMPLETED', label: 'Đã hoàn thành', color: 'success', border: 'border-emerald-500' },
  { value: 'PAUSED', label: 'Tạm dừng', color: 'warning', border: 'border-amber-400' },
];

// CSS nhúng đảm bảo Table luôn hiển thị thanh cuộn ngang khi bảng rộng hơn khung nhìn, và cố định cột Thao tác bên phải
const tableScrollStyles = `
  .quarterly-plan-table .ant-table-thead > tr > th {
    white-space: nowrap !important;
    word-break: keep-all !important;
    background-color: #f8fafc !important;
    font-weight: 600 !important;
    color: #334155 !important;
    font-size: 13px !important;
  }
  .quarterly-plan-table .ant-table-cell {
    word-break: break-word !important;
    overflow-wrap: anywhere !important;
  }
  .quarterly-plan-table .ant-tag {
    white-space: normal !important;
    word-break: break-word !important;
    height: auto !important;
    max-width: 100% !important;
  }
  .quarterly-plan-select {
    max-width: 100% !important;
    min-width: 0 !important;
  }
  .quarterly-plan-select .ant-select-selector {
    max-width: 100% !important;
    overflow: hidden !important;
  }
  .quarterly-plan-select .ant-select-selection-wrap {
    min-width: 0 !important;
    overflow: hidden !important;
  }
  .quarterly-plan-select .ant-select-selection-item,
  .quarterly-plan-select .ant-select-selection-placeholder {
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    white-space: nowrap !important;
  }
  /* Đảm bảo cột fixed: 'right' (Thao tác) có nền trắng, đổ bóng và nổi lên trên các cột khác khi cuộn */
  .quarterly-plan-table .ant-table-cell-fix-right,
  .quarterly-plan-table .ant-table-cell-fix-right-first {
    background-color: #ffffff !important;
    position: sticky !important;
    right: 0 !important;
    z-index: 2 !important;
    box-shadow: -4px 0 8px rgba(0, 0, 0, 0.06) !important;
  }
  .quarterly-plan-table .ant-table-thead .ant-table-cell-fix-right,
  .quarterly-plan-table .ant-table-thead .ant-table-cell-fix-right-first {
    background-color: #f8fafc !important;
    z-index: 3 !important;
  }
  .quarterly-plan-table .ant-table-row:hover .ant-table-cell-fix-right,
  .quarterly-plan-table .ant-table-row:hover .ant-table-cell-fix-right-first {
    background-color: #f0f7ff !important;
  }
  .quarterly-plan-table .ant-table-body,
  .quarterly-plan-table .ant-table-content {
    overflow-x: auto !important;
  }
  .quarterly-plan-table .ant-table-body::-webkit-scrollbar,
  .quarterly-plan-table .ant-table-content::-webkit-scrollbar {
    height: 8px !important;
  }
  .quarterly-plan-table .ant-table-body::-webkit-scrollbar-thumb,
  .quarterly-plan-table .ant-table-content::-webkit-scrollbar-thumb {
    background: #cbd5e1 !important;
    border-radius: 4px !important;
  }
  .quarterly-plan-table .ant-table-body::-webkit-scrollbar-thumb:hover,
  .quarterly-plan-table .ant-table-content::-webkit-scrollbar-thumb:hover {
    background: #94a3b8 !important;
  }
`;

const QuarterlyPlanPage = () => {
  const navigate = useNavigate();

  // Helper an toàn lọc tìm kiếm cho Select (tránh lỗi TypeError toLowerCase khi option.children là React node, array hoặc object)
  const safeFilterOption = (input, option) => {
    if (!input) return true;
    const search = input.toLowerCase().trim();
    // 1. Kiểm tra option.label
    if (typeof option?.label === 'string' && option.label.toLowerCase().includes(search)) {
      return true;
    }
    // 2. Kiểm tra option.value
    if (typeof option?.value === 'string' && option.value.toLowerCase().includes(search)) {
      return true;
    }
    // 3. Kiểm tra option.children nếu là string / number
    if (typeof option?.children === 'string' || typeof option?.children === 'number') {
      return String(option.children).toLowerCase().includes(search);
    }
    // 4. Kiểm tra option.children nếu là Array (như {u.name}{u.position...})
    if (Array.isArray(option?.children)) {
      const text = option.children
        .filter((c) => typeof c === 'string' || typeof c === 'number')
        .join('');
      return text.toLowerCase().includes(search);
    }
    return false;
  };

  const [loading, setLoading] = useState(false);
  const [plans, setPlans] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [currentPlan, setCurrentPlan] = useState(null);
  const [planItems, setPlanItems] = useState([]);

  // Metadata
  const [departments, setDepartments] = useState([]);
  const [bghUsers, setBghUsers] = useState([]);
  const [dbTaskGroups, setDbTaskGroups] = useState([]);

  // State chọn nhiều nhiệm vụ để xóa (Manager)
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [batchDeleting, setBatchDeleting] = useState(false);

  // Modals
  const [createPlanModalVisible, setCreatePlanModalVisible] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [createItemModalVisible, setCreateItemModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [progressModalVisible, setProgressModalVisible] = useState(false);
  const [progressItem, setProgressItem] = useState(null);

  // Modal Chi tiết nhiệm vụ
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [detailItem, setDetailItem] = useState(null);

  // Modal Lịch sử thay đổi nhiệm vụ
  const [historyModalVisible, setHistoryModalVisible] = useState(false);
  const [historyItem, setHistoryItem] = useState(null);

  // Modal Thống kê tiến độ theo Đơn vị (Phòng / Khoa / TT)
  const [deptStatsModalVisible, setDeptStatsModalVisible] = useState(false);
  const [deptStatsKeyword, setDeptStatsKeyword] = useState('');
  const [deptStatsFilter, setDeptStatsFilter] = useState('ALL'); // 'ALL' | 'OVERDUE' | 'ON_TIME'

  // Modal Import Excel
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importedPreviewList, setImportedPreviewList] = useState([]);

  // File Upload State
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [isUploading, setIsUploading] = useState(false);

  // State thu gọn / mở rộng từng nhóm nhiệm vụ
  const [collapsedGroups, setCollapsedGroups] = useState({});

  const toggleCollapseGroup = (groupName) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupName]: !prev[groupName],
    }));
  };

  const collapseAllGroups = () => {
    const all = {};
    groupedTasks.forEach((g) => {
      all[g.groupName] = true;
    });
    setCollapsedGroups(all);
  };

  const expandAllGroups = () => {
    setCollapsedGroups({});
  };

  // Forms
  const [planForm] = Form.useForm();
  const [itemForm] = Form.useForm();
  const [progressForm] = Form.useForm();

  // Filters
  const [filterYear, setFilterYear] = useState(null); // Lọc năm / năm học của kế hoạch
  const [filterDepartment, setFilterDepartment] = useState(null);
  const [filterBgh, setFilterBgh] = useState(null);
  const [filterStatus, setFilterStatus] = useState(null);
  const [searchKeyword, setSearchKeyword] = useState(''); // Tìm kiếm nội dung công việc thông minh
  const [searchDateRange, setSearchDateRange] = useState(null); // Khoảng thời gian thực hiện công việc

  // User Role Check & Profile
  const [userProfile, setUserProfile] = useState(null);
  const token = Cookies.get('accessToken');
  let currentUser = null;
  if (token) {
    try {
      currentUser = jwtDecode(token);
    } catch (e) {
      console.error(e);
    }
  }

  // Tải chi tiết thông tin người dùng (để có department và position chính xác)
  useEffect(() => {
    const fetchUserProfile = async () => {
      const uId = currentUser?.userId || currentUser?._id || currentUser?.id;
      if (!uId) return;
      try {
        const res = await getUserInfo(uId);
        if (res?.success && res?.data) {
          setUserProfile(res.data);
        } else if (res?.data) {
          setUserProfile(res.data);
        } else if (res?._id) {
          setUserProfile(res);
        }
      } catch (err) {
        console.error('Lỗi khi tải thông tin userProfile:', err);
      }
    };
    fetchUserProfile();
  }, [currentUser?.userId, currentUser?._id, currentUser?.id]);

  // Phân quyền chi tiết
  const isManager =
    currentUser?.role === 'manager' ||
    currentUser?.role === 'admin' ||
    userProfile?.role === 'manager' ||
    userProfile?.role === 'admin';

  const userPositionName = (
    userProfile?.position?.positionName ||
    currentUser?.position?.positionName ||
    ''
  ).toLowerCase();

  const currentUserId = String(currentUser?.userId || currentUser?._id || currentUser?.id || '');

  const isFormer = userPositionName.includes('nguyên') || userPositionName.includes('cựu');

  // Kiểm tra Ban Giám hiệu: có role 'bgh', thuộc bghUsers, hoặc chức vụ chứa "hiệu trưởng" đương nhiệm
  const isBgh =
    !isFormer &&
    (currentUser?.role === 'bgh' ||
      userProfile?.role === 'bgh' ||
      bghUsers.some((u) => String(u._id) === currentUserId) ||
      userPositionName.includes('hiệu trưởng') ||
      userPositionName.includes('ban giám hiệu'));

  // Kiểm tra Cấp trưởng, Cấp phó (Trưởng khoa, Phó khoa, Trưởng phòng, Phó phòng, Giám đốc TT,...)
  const isCapTruongOrPho =
    !isFormer &&
    (currentUser?.role === 'cappho' ||
      userProfile?.role === 'cappho' ||
      userPositionName.includes('trưởng') ||
      userPositionName.includes('phó') ||
      userPositionName.includes('giám đốc'));

  const isLeader = isCapTruongOrPho || isBgh;

  // ID đơn vị của người dùng hiện tại
  const myDepartmentId = String(
    userProfile?.department?._id ||
    userProfile?.department ||
    currentUser?.department?._id ||
    currentUser?.department ||
    ''
  );

  // Lấy danh sách các nhóm nhiệm vụ (ưu tiên từ DB quản lý trục công việc, sau đó là DEFAULT, sau đó là các nhóm đã có trong nhiệm vụ)
  const availableGroups = useMemo(() => {
    const list = [];
    // 1. Thêm các nhóm được quản lý trong DB (nếu có)
    if (dbTaskGroups && dbTaskGroups.length > 0) {
      dbTaskGroups.forEach((g) => {
        if (g.name && !list.includes(g.name.trim())) {
          list.push(g.name.trim());
        }
      });
    }
    // 2. Thêm các nhóm mặc định chuẩn nếu chưa có
    DEFAULT_TASK_GROUPS.forEach((g) => {
      if (!list.includes(g)) {
        list.push(g);
      }
    });
    // 3. Thêm các nhóm đã có từ planItems (nếu có nhóm tùy chỉnh trước đó)
    planItems.forEach((item) => {
      if (item.groupName && !list.includes(item.groupName.trim())) {
        list.push(item.groupName.trim());
      }
    });
    return list;
  }, [dbTaskGroups, planItems]);

  // Hàm tính số thứ tự tiếp theo cho một nhóm nhiệm vụ
  const getNextOrderForGroup = (groupName) => {
    if (!groupName) return 1;
    const itemsInGroup = planItems.filter(
      (item) => item.groupName && item.groupName.trim() === groupName.trim()
    );
    if (itemsInGroup.length === 0) return 1;
    const maxOrder = itemsInGroup.reduce((max, item) => {
      const ord = typeof item.order === 'number' && !isNaN(item.order) ? item.order : 0;
      return Math.max(max, ord);
    }, 0);
    // Nếu maxOrder >= itemsInGroup.length thì lấy maxOrder + 1, hoặc itemsInGroup.length + 1
    return Math.max(maxOrder + 1, itemsInGroup.length + 1);
  };

  // Nhóm danh mục đơn vị: Khoa, Phòng/Ban/Trung tâm, Khác và danh sách ID tất cả đơn vị
  const allDepartmentIds = useMemo(() => departments.map((d) => d._id), [departments]);

  const groupedDepartments = useMemo(() => {
    const facultyList = [];
    const departmentList = [];
    const otherList = [];

    departments.forEach((d) => {
      const name = (d.departmentName || '').toLowerCase();
      if (name.startsWith('khoa')) {
        facultyList.push(d);
      } else if (name.startsWith('phòng') || name.startsWith('trung tâm') || name.startsWith('ban')) {
        departmentList.push(d);
      } else {
        otherList.push(d);
      }
    });

    return [
      { label: 'Khoa chuyên môn', key: 'faculties', items: facultyList },
      { label: 'Phòng / Ban / Trung tâm', key: 'departments', items: departmentList },
      ...(otherList.length > 0 ? [{ label: 'Đơn vị khác', key: 'others', items: otherList }] : []),
    ].filter((g) => g.items.length > 0);
  }, [departments]);

  // Options dạng chuẩn cho AntD Select với OptGroup (loại bỏ hoàn toàn JSX trong OptGroup và Option children)
  const departmentSelectOptions = useMemo(() => {
    return groupedDepartments.map((grp) => ({
      label: grp.label,
      title: grp.label,
      options: grp.items.map((d) => ({
        label: d.departmentName,
        value: d._id,
      })),
    }));
  }, [groupedDepartments]);

  // Options dạng chuẩn cho Ban Giám hiệu
  const bghSelectOptions = useMemo(() => {
    return bghUsers.map((u) => ({
      label: `${u.name}${u.position?.positionName ? `: ${u.position.positionName}` : ''}`,
      value: u._id,
    }));
  }, [bghUsers]);

  // Options dạng chuẩn cho Nhóm nhiệm vụ
  const groupSelectOptions = useMemo(() => {
    return availableGroups.map((g) => ({
      label: g,
      value: g,
    }));
  }, [availableGroups]);

  // Tải danh mục ban đầu (chỉ lấy các đơn vị không bị giải thể) và danh sách trục công việc
  useEffect(() => {
    const fetchMetadata = async () => {
      try {
        const [metaRes, taskGroupsRes] = await Promise.allSettled([
          getQuarterlyPlanMetadata(),
          getQuarterlyTaskGroups({ activeOnly: true }),
        ]);

        if (metaRes.status === 'fulfilled' && metaRes.value?.success) {
          const rawDepts = metaRes.value.data.departments || [];
          const activeDepts = rawDepts.filter(
            (d) => !d.departmentName.toLowerCase().includes('giải thể')
          );
          setDepartments(activeDepts);
          setBghUsers(metaRes.value.data.bghUsers || []);
        }

        if (taskGroupsRes.status === 'fulfilled' && taskGroupsRes.value?.success) {
          setDbTaskGroups(taskGroupsRes.value.data || []);
        }
      } catch (err) {
        console.error('Lỗi tải metadata:', err);
      }
    };
    fetchMetadata();
  }, []);

  // Tải danh sách các Kế hoạch quý - Mặc định chọn kế hoạch của quý và năm hiện tại
  const loadPlans = async () => {
    try {
      setLoading(true);
      const res = await getQuarterlyPlans();
      if (res.success) {
        const planList = res.data || [];
        setPlans(planList);

        if (planList.length > 0 && !selectedPlanId) {
          // Tính toán quý và năm hiện tại
          const now = new Date();
          const currentMonth = now.getMonth() + 1; // 1 - 12
          const currentYear = now.getFullYear();
          const currentQuarter = Math.ceil(currentMonth / 3); // 1, 2, 3, 4

          // Tìm kế hoạch khớp quý & năm hiện tại (so sánh quarter và year hoặc startDate/endDate)
          let matchPlan = planList.find((p) => {
            const matchQ = Number(p.quarter) === currentQuarter;
            const matchY = Number(p.year) === currentYear || (p.academicYear && p.academicYear.includes(String(currentYear)));
            return matchQ && matchY;
          });

          // Nếu không thấy, tìm theo quý hiện tại
          if (!matchPlan) {
            matchPlan = planList.find((p) => Number(p.quarter) === currentQuarter);
          }

          // Fallback kế hoạch đầu tiên nếu không khớp
          const defaultPlan = matchPlan || planList[0];
          setSelectedPlanId(defaultPlan._id);
        }
      }
    } catch (err) {
      message.error('Lỗi tải danh sách kế hoạch quý');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, []);

  // Tải chi tiết kế hoạch khi chọn một kế hoạch cụ thể
  const loadPlanDetail = async (planId) => {
    if (!planId) return;
    try {
      setLoading(true);
      const res = await getQuarterlyPlanDetail(planId);
      if (res.success) {
        setCurrentPlan(res.data.plan);
        setPlanItems(res.data.items || []);
      }
    } catch (err) {
      message.error('Lỗi tải chi tiết kế hoạch quý');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedPlanId) {
      loadPlanDetail(selectedPlanId);
    }
  }, [selectedPlanId]);

  // Xử lý tạo / sửa Kế hoạch quý
  const handleSavePlan = async (values) => {
    try {
      const payload = {
        title: values.title,
        academicYear: values.academicYear,
        year: values.year,
        quarter: values.quarter,
        startDate: values.dateRange ? values.dateRange[0].toISOString() : null,
        endDate: values.dateRange ? values.dateRange[1].toISOString() : null,
        note: values.note,
      };

      if (editingPlan) {
        const res = await updateQuarterlyPlan(editingPlan._id, payload);
        if (res.success) {
          message.success('Đã cập nhật kế hoạch quý thành công!');
          setCreatePlanModalVisible(false);
          setEditingPlan(null);
          planForm.resetFields();
          await loadPlans();
          loadPlanDetail(editingPlan._id);
        }
      } else {
        const res = await createQuarterlyPlan(payload);
        if (res.success) {
          message.success('Đã tạo kế hoạch quý thành công!');
          setCreatePlanModalVisible(false);
          planForm.resetFields();
          await loadPlans();
          if (res.data?._id) {
            setSelectedPlanId(res.data._id);
          }
        }
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Lỗi khi lưu kế hoạch quý');
    }
  };

  // Xử lý xóa Kế hoạch quý
  const handleDeletePlan = async (planId) => {
    if (!planId) return;
    try {
      const res = await deleteQuarterlyPlan(planId);
      if (res.success) {
        message.success('Đã xóa kế hoạch quý thành công!');
        setSelectedPlanId(null);
        setCurrentPlan(null);
        setPlanItems([]);
        const updatedPlansRes = await getQuarterlyPlans();
        if (updatedPlansRes.success) {
          setPlans(updatedPlansRes.data || []);
          if (updatedPlansRes.data && updatedPlansRes.data.length > 0) {
            setSelectedPlanId(updatedPlansRes.data[0]._id);
          }
        }
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Lỗi khi xóa kế hoạch quý');
    }
  };

  // Upload file đính kèm
  const handleCustomUpload = async ({ file, onSuccess, onError }) => {
    try {
      setIsUploading(true);
      const formData = new FormData();
      formData.append('files', file);
      const res = await uploadRecordFiles(formData);
      if (res.success && res.data && res.data.length > 0) {
        const newFile = res.data[0];
        setUploadedFiles((prev) => [
          ...prev,
          {
            fileId: newFile.fileId,
            fileName: newFile.fileName,
            fileMimeType: newFile.fileMimeType,
            fileSize: newFile.fileSize,
            webViewLink: newFile.webViewLink,
          },
        ]);
        message.success(`Đã tải lên tệp: ${file.name}`);
        onSuccess(res, file);
      } else {
        throw new Error(res.message || 'Tải tệp thất bại');
      }
    } catch (err) {
      console.error(err);
      message.error(err.message || 'Lỗi khi tải tệp');
      onError(err);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveUploadedFile = (fileId) => {
    setUploadedFiles((prev) => prev.filter((f) => f.fileId !== fileId));
  };

  // Xử lý thêm / cập nhật Nhiệm vụ trong kế hoạch
  const handleSaveItem = async (values) => {
    try {
      const payload = {
        planId: selectedPlanId,
        groupName: values.groupName,
        order: values.order || 0,
        taskContent: values.taskContent,
        expectedOutcome: values.expectedOutcome,
        outputResult: values.outputResult,
        assignedDepartments: values.assignedDepartments || [],
        coordinatingDepartments: values.coordinatingDepartments || [],
        bghInCharge: values.bghInCharge || [],
        startDate: values.expectedRange ? values.expectedRange[0].toISOString() : null,
        expectedDeadline: values.expectedRange ? values.expectedRange[1].toISOString() : null,
        actualCompletedDate: values.actualCompletedDate ? values.actualCompletedDate.toISOString() : null,
        status: values.status || 'IN_PROGRESS',
        pauseReason: values.pauseReason || '',
        manualRemark: values.manualRemark,
        files: uploadedFiles,
      };

      if (editingItem) {
        const res = await updatePlanItem(editingItem._id, payload);
        if (res.success) {
          message.success('Đã cập nhật nhiệm vụ thành công!');
          setCreateItemModalVisible(false);
          setEditingItem(null);
          setUploadedFiles([]);
          itemForm.resetFields();
          loadPlanDetail(selectedPlanId);
        }
      } else {
        const res = await createPlanItem(payload);
        if (res.success) {
          message.success(
            res.message || 'Đã thêm nhiệm vụ và tự động phân công công việc cho Cấp trưởng đơn vị thành công!'
          );
          setCreateItemModalVisible(false);
          setUploadedFiles([]);
          itemForm.resetFields();
          loadPlanDetail(selectedPlanId);
        }
      }
    } catch (err) {
      message.error(err.response?.data?.message || 'Lỗi lưu thông tin nhiệm vụ');
    }
  };

  // Xử lý cập nhật tiến độ & ngày hoàn thành thực tế nhanh
  const handleUpdateProgress = async (values) => {
    if (!progressItem) return;
    try {
      const payload = {
        progressPercent: values.progressPercent,
        actualCompletedDate: values.actualCompletedDate ? values.actualCompletedDate.toISOString() : null,
        status: values.status,
        pauseReason: values.pauseReason || '',
      };
      const res = await updatePlanItem(progressItem._id, payload);
      if (res.success) {
        message.success('Đã cập nhật tiến độ công việc thành công!');
        setProgressModalVisible(false);
        setProgressItem(null);
        progressForm.resetFields();
        loadPlanDetail(selectedPlanId);
      }
    } catch (err) {
      message.error('Lỗi khi cập nhật tiến độ');
    }
  };

  // Xử lý xóa nhiệm vụ đơn lẻ
  const handleDeleteItem = async (itemId) => {
    try {
      const res = await deletePlanItem(itemId);
      if (res.success) {
        message.success('Đã xóa nhiệm vụ');
        setSelectedRowKeys((prev) => prev.filter((k) => k !== itemId));
        loadPlanDetail(selectedPlanId);
      }
    } catch (err) {
      message.error('Lỗi khi xóa nhiệm vụ');
    }
  };

  // Xử lý xóa nhiều nhiệm vụ đã chọn (Manager)
  const handleBatchDeleteItems = async () => {
    if (!selectedRowKeys || selectedRowKeys.length === 0) {
      message.warning('Vui lòng chọn ít nhất một nhiệm vụ để xóa');
      return;
    }
    try {
      setBatchDeleting(true);
      const res = await deleteMultiplePlanItems(selectedRowKeys);
      if (res.success) {
        message.success(res.message || `Đã xóa thành công ${res.data?.deletedCount || selectedRowKeys.length} nhiệm vụ`);
        setSelectedRowKeys([]);
        loadPlanDetail(selectedPlanId);
      } else {
        message.error(res.message || 'Xóa nhiều nhiệm vụ thất bại');
      }
    } catch (err) {
      console.error(err);
      message.error(err.response?.data?.message || 'Lỗi khi xóa nhiều nhiệm vụ');
    } finally {
      setBatchDeleting(false);
    }
  };

  // Xử lý kích hoạt quét và gửi thông báo nhắc nhở Kế hoạch quý thủ công
  const [triggeringReminders, setTriggeringReminders] = useState(false);
  const handleTriggerReminders = async () => {
    try {
      setTriggeringReminders(true);
      const res = await triggerPlanRemindersApi();
      if (res.success) {
        message.success(
          `Đã quét và gửi nhắc nhở thành công! (Gửi ${res.data?.emailSentCount || 0} email, tạo ${res.data?.notifCreatedCount || 0} thông báo chuông)`
        );
        if (selectedPlanId) loadPlanDetail(selectedPlanId);
      } else {
        message.error(res.message || 'Lỗi khi kích hoạt nhắc nhở');
      }
    } catch (err) {
      console.error(err);
      message.error(err.response?.data?.message || 'Lỗi khi gửi thông báo nhắc nhở');
    } finally {
      setTriggeringReminders(false);
    }
  };

  // ==========================================
  // XUẤT EXCEL KẾ HOẠCH QUÝ
  // ==========================================
  const handleExportExcel = () => {
    if (!currentPlan) {
      message.warning('Vui lòng chọn một kế hoạch quý để xuất Excel!');
      return;
    }

    try {
      const rows = [];
      // Tiêu đề lớn
      rows.push(['KẾ HOẠCH CÔNG TÁC TRỌNG TÂM THEO QUÝ']);
      rows.push([`Kế hoạch: ${currentPlan.title} (Quý ${currentPlan.quarter} - Năm học ${currentPlan.academicYear})`]);
      rows.push([`Thời gian: ${currentPlan.startDate ? dayjs(currentPlan.startDate).format('DD/MM/YYYY') : ''} - ${currentPlan.endDate ? dayjs(currentPlan.endDate).format('DD/MM/YYYY') : ''}`]);
      rows.push([]); // Dòng trống

      // Header bảng
      rows.push([
        'STT',
        'Nhóm nhiệm vụ / Trục kết quả',
        'Đầu việc',
        'Trình tự thực hiện',
        'Kết quả đầu ra / Sản phẩm (Phụ lục 3)',
        'Đơn vị chủ trì thực hiện',
        'Đơn vị phối hợp',
        'BGH Phụ trách',
        'Hạn dự kiến HT',
        'Thời gian thực tế HT',
        'Trạng thái',
        'Đánh giá nhận xét',
        'Ghi chú thêm',
      ]);

      filteredItems.forEach((item, idx) => {
        const assigned = item.assignedDepartments?.map((d) => d.departmentName).join(', ') || '';
        const coordinating = item.coordinatingDepartments?.map((d) => d.departmentName).join(', ') || '';
        const bgh = item.bghInCharge?.map((u) => `${u.name}${u.position?.positionName ? ` (${u.position.positionName})` : ''}`).join(', ') || '';
        
        let deadlineDisplay = '';
        if (item.startDate && item.expectedDeadline) {
          deadlineDisplay = `${dayjs(item.startDate).format('DD/MM/YYYY')} - ${dayjs(item.expectedDeadline).format('DD/MM/YYYY')}`;
        } else if (item.expectedDeadline) {
          deadlineDisplay = dayjs(item.expectedDeadline).format('DD/MM/YYYY');
        }

        const actualDateDisplay = item.actualCompletedDate ? dayjs(item.actualCompletedDate).format('DD/MM/YYYY') : '';

        rows.push([
          idx + 1,
          item.groupName || '',
          item.taskContent || '',
          item.expectedOutcome || '',
          item.outputResult || '',
          assigned,
          coordinating,
          bgh,
          deadlineDisplay,
          actualDateDisplay,
          item.status || '',
          item.autoRemark || '',
          item.manualRemark || '',
        ]);
      });

      const worksheet = XLSX.utils.aoa_to_sheet(rows);

      // Căn chỉnh độ rộng các cột
      worksheet['!cols'] = [
        { wch: 6 },  // STT
        { wch: 35 }, // Nhóm
        { wch: 45 }, // Đầu việc
        { wch: 30 }, // Trình tự thực hiện
        { wch: 30 }, // Kết quả đầu ra (PL3)
        { wch: 28 }, // Chủ trì
        { wch: 25 }, // Phối hợp
        { wch: 25 }, // BGH
        { wch: 25 }, // Hạn dự kiến
        { wch: 15 }, // Thực tế HT
        { wch: 15 }, // Trạng thái
        { wch: 30 }, // Nhận xét
        { wch: 25 }, // Ghi chú
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, `KeHoach_Q${currentPlan.quarter}`);

      const fileName = `Ke_Hoach_Quy_${currentPlan.quarter}_${currentPlan.academicYear.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`;
      XLSX.writeFile(workbook, fileName);
      message.success('Xuất tệp Excel thành công!');
    } catch (err) {
      console.error(err);
      message.error('Lỗi khi xuất tệp Excel');
    }
  };

  // ==========================================
  // TẢI FILE MẪU IMPORT EXCEL (CÓ SHEET PHỤ DANH MỤC)
  // ==========================================
  const handleDownloadSampleExcel = () => {
    try {
      const sampleRows = [
        [
          'STT',
          'Nhóm nhiệm vụ (*)',
          'Đầu việc (*)',
          'Trình tự thực hiện',
          'Kết quả đầu ra / Sản phẩm (Phụ lục 3)',
          'Đơn vị chủ trì (*)',
          'Đơn vị phối hợp',
          'BGH Phụ trách (*)',
          'Ngày bắt đầu (DD/MM/YYYY)',
          'Hạn hoàn thành (*) (DD/MM/YYYY)',
          'Ngày thực tế HT (nếu có)',
          'Ghi chú',
        ],
        [
          1,
          'I. CÔNG TÁC CHÍNH TRỊ - TƯ TƯỞNG',
          'Phong trào "Học tập và làm theo tư tưởng, đạo đức, phong cách Hồ Chí Minh"',
          'Báo cáo chuyên đề và Kế hoạch thực hiện',
          'Báo cáo tổng hợp',
          'Khoa Giáo dục đại cương',
          'Khoa Kinh tế - Du lịch',
          'Nguyễn Trí Dũng',
          '01/06/2026',
          '15/06/2026',
          '15/06/2026',
          'Nhiệm vụ trọng tâm quý',
        ],
        [
          2,
          'III. QUẢN LÝ CHUYÊN MÔN',
          'Tổ chức Hội thảo đổi mới phương pháp giảng dạy tích hợp số hóa',
          'Kỷ yếu hội thảo và danh sách giảng viên tham dự',
          'Hội nghị / Hội thảo',
          'Khoa Công nghệ thông tin - Kỹ thuật điện',
          'Khoa Chăm sóc sắc đẹp - Nuôi dưỡng trẻ',
          'Nguyễn Trí Dũng',
          '10/06/2026',
          '25/06/2026',
          '',
          'Tổ chức trực tiếp tại Hội trường A',
        ],
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(sampleRows);
      worksheet['!cols'] = [
        { wch: 6 },
        { wch: 35 },
        { wch: 45 },
        { wch: 30 },
        { wch: 32 },
        { wch: 35 },
        { wch: 30 },
        { wch: 25 },
        { wch: 20 },
        { wch: 25 },
        { wch: 25 },
        { wch: 25 },
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Mau_Import_Nhiem_Vu');

      // Sheet phụ 1: Danh sách Đơn vị (để sao chép chuẩn xác không lỗi)
      const deptRows = [
        ['STT', 'Mã đơn vị', 'Tên đơn vị (Copy tên này vào cột Đơn vị chủ trì / phối hợp)'],
        ...departments.map((d, i) => [i + 1, d.departmentCode || '', d.departmentName]),
      ];
      const deptSheet = XLSX.utils.aoa_to_sheet(deptRows);
      deptSheet['!cols'] = [{ wch: 6 }, { wch: 15 }, { wch: 45 }];
      XLSX.utils.book_append_sheet(workbook, deptSheet, 'Danh_Muc_Don_Vi');

      // Sheet phụ 2: Danh sách Ban Giám hiệu
      const bghRows = [
        ['STT', 'Họ và tên BGH (Copy tên này vào cột BGH Phụ trách)', 'Chức vụ'],
        ...bghUsers.map((u, i) => [i + 1, u.name, u.position?.positionName || '']),
      ];
      const bghSheet = XLSX.utils.aoa_to_sheet(bghRows);
      bghSheet['!cols'] = [{ wch: 6 }, { wch: 30 }, { wch: 25 }];
      XLSX.utils.book_append_sheet(workbook, bghSheet, 'Danh_Muc_BGH');

      // Sheet phụ 3: Danh sách Nhóm nhiệm vụ chuẩn
      const groupRows = [
        ['STT', 'Tên nhóm nhiệm vụ chuẩn (Copy vào cột Nhóm nhiệm vụ)'],
        ...DEFAULT_TASK_GROUPS.map((g, i) => [i + 1, g]),
      ];
      const groupSheet = XLSX.utils.aoa_to_sheet(groupRows);
      groupSheet['!cols'] = [{ wch: 6 }, { wch: 45 }];
      XLSX.utils.book_append_sheet(workbook, groupSheet, 'Danh_Muc_Nhom_Nhiem_Vu');

      // Sheet phụ 4: Danh mục Kết quả đầu ra / Sản phẩm chuẩn (Phụ lục 3)
      const outputRows = [
        ['STT', 'Kết quả đầu ra / Sản phẩm chuẩn (Copy vào cột Kết quả đầu ra)'],
        ...OUTPUT_RESULT_OPTIONS.map((opt, i) => [i + 1, opt]),
      ];
      const outputSheet = XLSX.utils.aoa_to_sheet(outputRows);
      outputSheet['!cols'] = [{ wch: 6 }, { wch: 40 }];
      XLSX.utils.book_append_sheet(workbook, outputSheet, 'Danh_Muc_Ket_Qua_PL3');

      XLSX.writeFile(workbook, 'Mau_Import_Nhiem_Vu_Ke_Hoach_Quy.xlsx');
      message.success('Đã tải tệp mẫu Excel có kèm các Sheet phụ tra cứu thành công!');
    } catch (err) {
      console.error(err);
      message.error('Lỗi tải file mẫu');
    }
  };

  // ==========================================
  // XỬ LÝ ĐỌC FILE EXCEL ĐỂ IMPORT
  // ==========================================
  const handleReadExcelFile = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

        if (json.length < 2) {
          message.warning('Tệp Excel không có dòng dữ liệu hợp lệ!');
          return;
        }

        // Tìm dòng header
        let headerRowIndex = -1;
        for (let i = 0; i < Math.min(json.length, 5); i++) {
          const row = json[i] || [];
          if (row.some((cell) => typeof cell === 'string' && (cell.toLowerCase().includes('nội dung') || cell.toLowerCase().includes('đầu việc')))) {
            headerRowIndex = i;
            break;
          }
        }

        if (headerRowIndex === -1) headerRowIndex = 0;

        const headerRow = (json[headerRowIndex] || []).map((c) => String(c || '').toLowerCase().trim());
        const hasOutputCol = headerRow.some((c) => c.includes('kết quả đầu ra') || c.includes('sản phẩm') || c.includes('phụ lục 3'));

        const dataRows = json.slice(headerRowIndex + 1);
        const parsedItems = [];

        // Helper parse ngày dd/mm/yyyy
        const parseDate = (val) => {
          if (!val) return null;
          if (val instanceof Date) return val.toISOString();
          const str = String(val).trim();
          const parts = str.split(/[/.-]/);
          if (parts.length === 3) {
            const d = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10) - 1;
            const y = parseInt(parts[2], 10);
            const dt = new Date(y, m, d, 12, 0, 0);
            if (!isNaN(dt.getTime())) return dt.toISOString();
          }
          const dt = new Date(str);
          return !isNaN(dt.getTime()) ? dt.toISOString() : null;
        };

        dataRows.forEach((row, idx) => {
          if (!row || row.length === 0) return;
          const order = parseInt(row[0], 10) || (idx + 1);
          const groupName = row[1] ? String(row[1]).trim() : 'I. CÔNG TÁC CHÍNH TRỊ - TƯ TƯỞNG';
          const taskContent = row[2] ? String(row[2]).trim() : '';
          const expectedOutcome = row[3] ? String(row[3]).trim() : '';

          let outputResult = '';
          let assignedStr = '';
          let coordStr = '';
          let bghStr = '';
          let startDate = null;
          let expectedDeadline = null;
          let actualCompletedDate = null;
          let manualRemark = '';

          if (hasOutputCol) {
            outputResult = row[4] ? String(row[4]).trim() : '';
            assignedStr = row[5] ? String(row[5]).trim() : '';
            coordStr = row[6] ? String(row[6]).trim() : '';
            bghStr = row[7] ? String(row[7]).trim() : '';
            startDate = parseDate(row[8]);
            expectedDeadline = parseDate(row[9]);
            actualCompletedDate = parseDate(row[10]);
            manualRemark = row[11] ? String(row[11]).trim() : '';
          } else {
            assignedStr = row[4] ? String(row[4]).trim() : '';
            coordStr = row[5] ? String(row[5]).trim() : '';
            bghStr = row[6] ? String(row[6]).trim() : '';
            startDate = parseDate(row[7]);
            expectedDeadline = parseDate(row[8]);
            actualCompletedDate = parseDate(row[9]);
            manualRemark = row[10] ? String(row[10]).trim() : '';
          }

          if (taskContent) {
            parsedItems.push({
              order,
              groupName,
              taskContent,
              expectedOutcome,
              outputResult,
              assignedDepartmentNames: assignedStr ? assignedStr.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean) : [],
              coordinatingDepartmentNames: coordStr ? coordStr.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean) : [],
              bghNames: bghStr ? bghStr.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean) : [],
              startDate,
              expectedDeadline,
              actualCompletedDate,
              manualRemark,
            });
          }
        });

        if (parsedItems.length === 0) {
          message.warning('Không tìm thấy nhiệm vụ nào có nội dung trong tệp!');
          return;
        }

        setImportedPreviewList(parsedItems);
        message.success(`Đã đọc ${parsedItems.length} nhiệm vụ từ Excel. Vui lòng kiểm tra và xác nhận!`);
      } catch (err) {
        console.error(err);
        message.error('Lỗi khi phân tích tệp Excel: ' + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
    return false; // Chặn upload mặc định của Antd
  };

  // Xác nhận lưu Import
  const handleConfirmImport = async () => {
    if (!selectedPlanId) {
      message.error('Vui lòng chọn Kế hoạch quý cần import vào!');
      return;
    }

    if (importedPreviewList.length === 0) {
      message.warning('Chưa có danh sách nhiệm vụ để import!');
      return;
    }

    try {
      setImportLoading(true);
      const res = await importPlanItems({
        planId: selectedPlanId,
        items: importedPreviewList,
      });

      if (res.success) {
        message.success(res.message || 'Import danh sách nhiệm vụ thành công!');
        setImportModalVisible(false);
        setImportedPreviewList([]);
        loadPlanDetail(selectedPlanId);
      } else {
        message.error(res.message || 'Lỗi khi import');
      }
    } catch (err) {
      console.error(err);
      message.error(err.response?.data?.message || 'Lỗi hệ thống khi import danh sách');
    } finally {
      setImportLoading(false);
    }
  };

  // Danh sách các năm / năm học duy nhất từ danh sách kế hoạch
  const availableYears = useMemo(() => {
    const setY = new Set();
    plans.forEach((p) => {
      if (p.academicYear) setY.add(p.academicYear.trim());
      else if (p.year) setY.add(String(p.year));
    });
    return Array.from(setY).sort().reverse();
  }, [plans]);

  // Danh sách kế hoạch sau khi lọc theo Năm (nếu có chọn)
  const filteredPlans = useMemo(() => {
    if (!filterYear) return plans;
    return plans.filter((p) => {
      return (
        (p.academicYear && p.academicYear.includes(filterYear)) ||
        (p.year && String(p.year) === String(filterYear))
      );
    });
  }, [plans, filterYear]);

  // Lọc dữ liệu nhiệm vụ theo các tiêu chí (Đơn vị, BGH, Từ khóa, Ngày) - CHƯA bao gồm filterStatus để tính Thống kê chuẩn xác
  const baseFilteredItems = useMemo(() => {
    return planItems.filter((item) => {
      // 0. Phân quyền hiển thị theo người dùng:
      // - Manager / Admin / Ban Giám hiệu: Xem toàn bộ danh sách nhiệm vụ của kế hoạch
      // - Cấp trưởng / Cấp phó / Tài khoản thuộc đơn vị: Chỉ hiển thị những nhiệm vụ mà đơn vị mình
      //   được phân công là "Đơn vị chủ trì" HOẶC "Đơn vị phối hợp".
      if (!isManager && !isBgh) {
        if (myDepartmentId) {
          const inAssigned = item.assignedDepartments?.some(
            (d) => String(d._id || d) === myDepartmentId
          );
          const inCoord = item.coordinatingDepartments?.some(
            (d) => String(d._id || d) === myDepartmentId
          );
          if (!inAssigned && !inCoord) {
            return false;
          }
        }
      }

      // 1. Lọc đơn vị: kiểm tra cả Đơn vị chủ trì và Đơn vị phối hợp
      if (filterDepartment) {
        const inAssigned = item.assignedDepartments?.some((d) => (d._id || d) === filterDepartment);
        const inCoord = item.coordinatingDepartments?.some((d) => (d._id || d) === filterDepartment);
        if (!inAssigned && !inCoord) return false;
      }

      // 2. Lọc Ban Giám hiệu: kiểm tra trong bghInCharge
      if (filterBgh) {
        const matchBgh = item.bghInCharge?.some((u) => (u._id || u) === filterBgh);
        if (!matchBgh) return false;
      }

      // 3. Tìm kiếm nội dung công việc thông minh (từ khóa trong taskContent, expectedOutcome, outputResult, manualRemark)
      if (searchKeyword && searchKeyword.trim()) {
        const kw = searchKeyword.trim().toLowerCase();
        const content = (item.taskContent || '').toLowerCase();
        const outcome = (item.expectedOutcome || '').toLowerCase();
        const output = (item.outputResult || '').toLowerCase();
        const remark = (item.manualRemark || '').toLowerCase();
        const pause = (item.pauseReason || '').toLowerCase();
        if (!content.includes(kw) && !outcome.includes(kw) && !output.includes(kw) && !remark.includes(kw) && !pause.includes(kw)) {
          return false;
        }
      }

      // 4. Lọc theo khoảng thời gian thực hiện (searchDateRange)
      if (searchDateRange && searchDateRange[0] && searchDateRange[1]) {
        const startFilter = searchDateRange[0].startOf('day').valueOf();
        const endFilter = searchDateRange[1].endOf('day').valueOf();

        const itemStart = item.startDate ? dayjs(item.startDate).startOf('day').valueOf() : null;
        const itemDeadline = item.expectedDeadline ? dayjs(item.expectedDeadline).endOf('day').valueOf() : null;
        const itemActual = item.actualCompletedDate ? dayjs(item.actualCompletedDate).valueOf() : null;

        // Công việc thuộc khoảng thời gian nếu hạn hoặc ngày bắt đầu hoặc ngày hoàn thành giao thoa với khoảng lọc
        const hasOverlap =
          (itemDeadline && itemDeadline >= startFilter && itemDeadline <= endFilter) ||
          (itemStart && itemStart >= startFilter && itemStart <= endFilter) ||
          (itemStart && itemDeadline && itemStart <= startFilter && itemDeadline >= endFilter) ||
          (itemActual && itemActual >= startFilter && itemActual <= endFilter);

        if (!hasOverlap) return false;
      }

      return true;
    });
  }, [
    planItems,
    isManager,
    isBgh,
    myDepartmentId,
    filterDepartment,
    filterBgh,
    searchKeyword,
    searchDateRange,
  ]);

  // Thống kê nhanh: Tự động cập nhật theo toàn bộ bộ lọc đang áp dụng (Đơn vị, BGH, Từ khóa, Ngày)
  const statistics = useMemo(() => {
    const total = baseFilteredItems.length;
    // Đã hoàn thành (có actualCompletedDate hoặc status === 'COMPLETED')
    const completed = baseFilteredItems.filter(
      (i) => i.actualCompletedDate || i.status === 'COMPLETED'
    ).length;
    // Đúng / Trước hạn (autoRemarkStatus là 'ON_TIME' hoặc 'EARLY')
    const onTime = baseFilteredItems.filter(
      (i) => i.autoRemarkStatus === 'ON_TIME' || i.autoRemarkStatus === 'EARLY'
    ).length;
    // Trễ / Quá hạn (autoRemarkStatus là 'OVERDUE' hoặc 'LATE' hoặc status === 'OVERDUE')
    const overdue = baseFilteredItems.filter(
      (i) => i.autoRemarkStatus === 'OVERDUE' || i.autoRemarkStatus === 'LATE' || i.status === 'OVERDUE'
    ).length;
    // Đang triển khai (chưa hoàn thành và autoRemarkStatus hoặc status là 'IN_PROGRESS' hoặc 'NOT_STARTED' không quá hạn)
    const inProgress = baseFilteredItems.filter(
      (i) =>
        !i.actualCompletedDate &&
        i.status !== 'COMPLETED' &&
        (i.status === 'IN_PROGRESS' || i.autoRemarkStatus === 'IN_PROGRESS')
    ).length;

    return { total, completed, onTime, overdue, inProgress };
  }, [baseFilteredItems]);

  // Lọc dữ liệu nhiệm vụ cuối cùng để hiển thị lên bảng (kết hợp thêm filterStatus)
  const filteredItems = useMemo(() => {
    if (!filterStatus) return baseFilteredItems;

    return baseFilteredItems.filter((item) => {
      // Hỗ trợ các giá trị bộ lọc ghép:
      // 'ON_TIME_OR_EARLY': Đúng / Trước hạn
      if (filterStatus === 'ON_TIME_OR_EARLY') {
        return item.autoRemarkStatus === 'ON_TIME' || item.autoRemarkStatus === 'EARLY';
      }
      // 'LATE_OR_OVERDUE': Trễ / Quá hạn
      if (filterStatus === 'LATE_OR_OVERDUE') {
        return (
          item.autoRemarkStatus === 'OVERDUE' ||
          item.autoRemarkStatus === 'LATE' ||
          item.status === 'OVERDUE'
        );
      }
      // 'COMPLETED': Đã hoàn thành
      if (filterStatus === 'COMPLETED') {
        return item.status === 'COMPLETED' || !!item.actualCompletedDate;
      }
      // 'IN_PROGRESS': Đang triển khai
      if (filterStatus === 'IN_PROGRESS') {
        return (
          !item.actualCompletedDate &&
          item.status !== 'COMPLETED' &&
          (item.status === 'IN_PROGRESS' || item.autoRemarkStatus === 'IN_PROGRESS')
        );
      }

      // Trường hợp khớp đơn lẻ
      const matchAuto = item.autoRemarkStatus === filterStatus;
      const matchWorkStatus = item.status === filterStatus;
      return matchAuto || matchWorkStatus;
    });
  }, [baseFilteredItems, filterStatus]);

  // Gom nhóm danh sách nhiệm vụ theo groupName
  const groupedTasks = useMemo(() => {
    const map = new Map();
    filteredItems.forEach((item) => {
      const gName = (item.groupName && item.groupName.trim()) || 'I. CÔNG TÁC CHÍNH TRỊ - TƯ TƯỞNG';
      if (!map.has(gName)) {
        map.set(gName, []);
      }
      map.get(gName).push(item);
    });

    const groups = [];
    map.forEach((items, groupName) => {
      items.sort((a, b) => (a.order || 0) - (b.order || 0));
      groups.push({ groupName, items });
    });

    return groups;
  }, [filteredItems]);

  // Thống kê tiến độ theo từng Đơn vị (Phòng, Khoa, Trung tâm)
  const departmentStats = useMemo(() => {
    if (!currentPlan || !planItems || planItems.length === 0) return [];

    const deptMap = new Map();

    planItems.forEach((item) => {
      const depts = item.assignedDepartments || [];
      depts.forEach((d) => {
        const dId = String(d._id || d);
        let stat = deptMap.get(dId);
        if (!stat) {
          const deptObj = departments.find(dep => String(dep._id) === dId);
          stat = {
            departmentId: dId,
            departmentName: d.departmentName || deptObj?.departmentName || "Đơn vị khác",
            departmentCode: d.departmentCode || deptObj?.departmentCode || "",
            totalTasks: 0,
            onTimeCount: 0,
            inProgressCount: 0,
            overdueCount: 0,
            completedCount: 0,
            tasks: []
          };
          deptMap.set(dId, stat);
        }

        stat.totalTasks += 1;
        stat.tasks.push(item);

        const isOnTime = item.autoRemarkStatus === "ON_TIME" || item.autoRemarkStatus === "EARLY";
        const isOverdue = item.autoRemarkStatus === "OVERDUE" || item.autoRemarkStatus === "LATE" || item.status === "OVERDUE";
        const isCompleted = item.status === "COMPLETED" || !!item.actualCompletedDate;
        const isInProgress = !isCompleted && !isOverdue;

        if (isOnTime) stat.onTimeCount += 1;
        if (isOverdue) stat.overdueCount += 1;
        if (isCompleted) stat.completedCount += 1;
        if (isInProgress) stat.inProgressCount += 1;
      });
    });

    const list = Array.from(deptMap.values())
      .filter((d) => d.totalTasks > 0)
      .map((d) => {
        const rate = d.totalTasks > 0 ? Math.round((d.onTimeCount / d.totalTasks) * 100) : 0;
        return { ...d, onTimeRate: rate };
      })
      .sort((a, b) => b.totalTasks - a.totalTasks);

    return list;
  }, [currentPlan, planItems, departments]);

  const filteredDeptStats = useMemo(() => {
    let list = departmentStats;
    if (deptStatsFilter === 'OVERDUE') {
      list = list.filter(d => d.overdueCount > 0);
    } else if (deptStatsFilter === 'ON_TIME') {
      list = list.filter(d => d.onTimeCount > 0);
    } else if (deptStatsFilter === 'PERFECT') {
      list = list.filter(d => d.onTimeCount === d.totalTasks);
    }

    if (deptStatsKeyword.trim()) {
      const kw = deptStatsKeyword.trim().toLowerCase();
      list = list.filter(d => 
        (d.departmentName && d.departmentName.toLowerCase().includes(kw)) ||
        (d.departmentCode && d.departmentCode.toLowerCase().includes(kw))
      );
    }
    return list;
  }, [departmentStats, deptStatsFilter, deptStatsKeyword]);

  // Render danh sách file đính kèm
  const renderFileList = (files) => {
    if (!files || files.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-1.5 mt-1.5">
        {files.map((f, idx) => (
          <a
            key={f.fileId || idx}
            href={f.webViewLink || `/api/online-records/file/${f.fileId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs border border-blue-200 transition-colors"
            title={f.fileName}
          >
            <PaperClipOutlined className="text-blue-500" />
            <span className="max-w-[140px] truncate">{f.fileName}</span>
          </a>
        ))}
      </div>
    );
  };

  // Cấu hình các cột của Bảng Kế Hoạch Quý (STT đánh số tăng dần theo hàng)
  const columns = [
    {
      title: 'STT',
      key: 'rowNumber',
      width: 55,
      align: 'center',
      render: (_, __, index) => <span className="font-semibold text-slate-600">{index + 1}</span>,
    },
    {
      title: 'Đầu việc & Trình tự thực hiện',
      key: 'taskContent',
      width: 300,
      render: (_, record) => (
        <div className="space-y-1">
          <div className="font-semibold text-slate-800 text-sm leading-snug">
            {record.taskContent}
          </div>
          {record.expectedOutcome && (
            <div className="text-xs text-slate-500 italic">
              <span className="font-medium text-slate-600">Trình tự thực hiện:</span> {record.expectedOutcome}
            </div>
          )}
          {record.createdTaskId && (
            <div className="pt-0.5">
              <a
                href={`/schedule?taskId=${record.createdTaskId._id || record.createdTaskId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-medium border border-indigo-200 transition-colors shadow-2xs"
                title="Nhấp để xem công việc đã được tự động phân công trên lịch"
              >
                <ScheduleOutlined className="text-indigo-600 text-xs" />
                <span>Xem công việc phân công</span>
                <LinkOutlined className="text-[10px] text-indigo-400" />
              </a>
            </div>
          )}
          {renderFileList(record.files)}
        </div>
      ),
    },
    {
      title: 'Kết quả đầu ra',
      key: 'outputResult',
      dataIndex: 'outputResult',
      width: 170,
      render: (val, record) => {
        const out = val || record.outputResult || record.expectedOutcome;
        if (!out) return <span className="text-slate-300 italic text-xs">—</span>;
        return (
          <Tag color="green" className="mr-0 font-medium text-xs whitespace-normal break-words py-0.5 max-w-full">
            {out}
          </Tag>
        );
      },
    },
    {
      title: 'Phân công đơn vị',
      key: 'departments',
      width: 210,
      render: (_, record) => (
        <div className="space-y-1.5 text-xs max-h-36 overflow-y-auto pr-1">
          <div>
            <span className="text-slate-400 font-medium block">Chủ trì thực hiện:</span>
            {record.assignedDepartments && record.assignedDepartments.length > 0 ? (
              <div className="flex flex-wrap gap-1 mt-0.5">
                {record.assignedDepartments.map((d) => (
                  <Tag
                    color="cyan"
                    key={d._id}
                    className="font-medium mr-0 text-[11px] max-w-full whitespace-normal break-words py-0.5"
                  >
                    {d.departmentName}
                  </Tag>
                ))}
              </div>
            ) : (
              <span className="text-slate-400 italic">Chưa phân công</span>
            )}
          </div>
          {record.coordinatingDepartments && record.coordinatingDepartments.length > 0 && (
            <div>
              <span className="text-slate-400 font-medium block">Phối hợp:</span>
              <div className="flex flex-wrap gap-1 mt-0.5">
                {record.coordinatingDepartments.map((d) => (
                  <Tag
                    key={d._id}
                    className="text-slate-600 mr-0 text-[11px] max-w-full whitespace-normal break-words py-0.5"
                  >
                    {d.departmentName}
                  </Tag>
                ))}
              </div>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'BGH Phụ trách',
      dataIndex: 'bghInCharge',
      key: 'bghInCharge',
      width: 160,
      render: (bghList) => (
        <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
          {bghList && bghList.length > 0 ? (
            bghList.map((u) => (
              <Tag
                color="purple"
                key={u._id}
                className="font-medium block text-center mr-0 text-[11px] whitespace-normal break-words py-0.5"
              >
                {u.name}
              </Tag>
            ))
          ) : (
            <span className="text-slate-400 italic text-xs">Ban Giám hiệu</span>
          )}
        </div>
      ),
    },
    {
      title: 'Hạn dự kiến HT',
      key: 'expectedDeadline',
      width: 130,
      align: 'center',
      render: (_, record) => {
        if (record.startDate && record.expectedDeadline) {
          return (
            <div className="text-xs font-semibold text-slate-700 leading-tight space-y-0.5">
              <div>{dayjs(record.startDate).format('DD/MM/YYYY')}</div>
              <div className="text-[10px] text-slate-400 font-normal">đến</div>
              <div className="text-blue-700">{dayjs(record.expectedDeadline).format('DD/MM/YYYY')}</div>
            </div>
          );
        }
        return (
          <span className="text-xs font-semibold text-slate-700">
            {record.expectedDeadline ? dayjs(record.expectedDeadline).format('DD/MM/YYYY') : '—'}
          </span>
        );
      },
    },
    {
      title: 'Thực tế HT',
      dataIndex: 'actualCompletedDate',
      key: 'actualCompletedDate',
      width: 120,
      align: 'center',
      render: (completed, record) => (
        <div className="space-y-1">
          {completed ? (
            <Tag color="green" className="font-bold mr-0">
              {dayjs(completed).format('DD/MM/YYYY')}
            </Tag>
          ) : isManager ? (
            <Button
              size="small"
              type="dashed"
              icon={<AuditOutlined />}
              onClick={() => {
                setProgressItem(record);
                progressForm.setFieldsValue({
                  progressPercent: record.progressPercent || 0,
                  actualCompletedDate: record.actualCompletedDate ? dayjs(record.actualCompletedDate) : dayjs(),
                  status: record.status || 'IN_PROGRESS',
                  pauseReason: record.pauseReason || '',
                });
                setProgressModalVisible(true);
              }}
              className="text-xs text-blue-600 border-blue-300 hover:text-blue-500"
            >
              Cập nhật
            </Button>
          ) : (
            <span className="text-xs text-slate-400 italic">Chưa hoàn thành</span>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 130,
      align: 'center',
      render: (status, record) => {
        const opt = STATUS_OPTIONS.find((s) => s.value === status) || STATUS_OPTIONS[0];
        if (status === 'PAUSED' && record.pauseReason) {
          return (
            <Tooltip title={`Lý do: ${record.pauseReason}`}>
              <Tag color={opt.color} className="font-semibold mr-0 cursor-pointer">
                {opt.label}
              </Tag>
            </Tooltip>
          );
        }
        return (
          <Tag color={opt.color} className="font-semibold mr-0">
            {opt.label}
          </Tag>
        );
      },
    },
    {
      title: 'Nhận xét tự động',
      key: 'autoRemark',
      width: 160,
      align: 'center',
      render: (_, record) => {
        const meta = REMARK_STATUS_MAP[record.autoRemarkStatus] || REMARK_STATUS_MAP.NOT_STARTED;
        return (
          <div
            className="p-1.5 rounded-lg text-xs font-semibold text-center border space-y-0.5"
            style={{
              backgroundColor: meta.bg,
              borderColor: meta.border,
              color: meta.textColor,
            }}
          >
            <div className="flex items-center justify-center gap-1">
              {meta.icon}
              <span>{meta.label}</span>
            </div>
            <div className="text-[11px] font-normal leading-tight opacity-90">
              {record.autoRemark}
            </div>
          </div>
        );
      },
    },
    {
      title: 'Ghi chú',
      dataIndex: 'manualRemark',
      key: 'manualRemark',
      width: 170,
      render: (text) => (
        <div className="text-xs text-slate-600 italic max-h-24 overflow-y-auto pr-1">
          {text ? (
            <span className="whitespace-pre-line">{text}</span>
          ) : (
            <span className="text-slate-300">—</span>
          )}
        </div>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 96,
      align: 'center',
      fixed: 'right',
      render: (_, record) => (
        <div className="flex flex-col items-center justify-center gap-1.5 py-1">
          {/* Hàng 1: Xem chi tiết & Lịch sử */}
          <div className="flex items-center justify-center gap-1">
            {/* Nút Xem Chi Tiết cho Manager, Cấp trưởng, Cấp phó */}
            {(isManager || isLeader) && (
              <Tooltip title="Xem chi tiết">
                <Button
                  type="text"
                  size="small"
                  className="w-7 h-7 flex items-center justify-center p-0 rounded-lg hover:bg-emerald-50 text-emerald-600 border border-transparent hover:border-emerald-200 transition-colors"
                  icon={<EyeOutlined className="text-emerald-600 text-sm" />}
                  onClick={() => {
                    setDetailItem(record);
                    setDetailModalVisible(true);
                  }}
                />
              </Tooltip>
            )}

            {/* Nút Xem lịch sử thay đổi */}
            <Tooltip title="Lịch sử thay đổi">
              <Button
                type="text"
                size="small"
                className="w-7 h-7 flex items-center justify-center p-0 rounded-lg hover:bg-purple-50 text-purple-600 border border-transparent hover:border-purple-200 transition-colors"
                icon={<HistoryOutlined className="text-purple-600 text-sm" />}
                onClick={() => {
                  setHistoryItem(record);
                  setHistoryModalVisible(true);
                }}
              />
            </Tooltip>
          </div>

          {/* Hàng 2: Nộp báo cáo & Chỉnh sửa / Xóa */}
          <div className="flex items-center justify-center gap-1">
            {/* Nút Nộp báo cáo cho Cấp trưởng, Cấp phó (kể cả Manager) */}
            {(isLeader || isManager) && (
              <Tooltip title="Nộp báo cáo trực tuyến">
                <Button
                  type="text"
                  size="small"
                  className="w-7 h-7 flex items-center justify-center p-0 rounded-lg hover:bg-blue-50 text-blue-600 border border-transparent hover:border-blue-200 transition-colors"
                  icon={<SendOutlined className="text-blue-600 text-sm" />}
                  onClick={() => navigate('/online-records/submit')}
                />
              </Tooltip>
            )}

            {/* Nút Chỉnh sửa chỉ dành cho Manager */}
            {isManager && (
              <Tooltip title="Chỉnh sửa nhiệm vụ">
                <Button
                  type="text"
                  size="small"
                  className="w-7 h-7 flex items-center justify-center p-0 rounded-lg hover:bg-amber-50 text-amber-600 border border-transparent hover:border-amber-200 transition-colors"
                  icon={<EditOutlined className="text-amber-600 text-sm" />}
                  onClick={() => {
                    setEditingItem(record);
                    setUploadedFiles(record.files || []);
                    itemForm.setFieldsValue({
                      groupName: record.groupName,
                      order: record.order,
                      taskContent: record.taskContent,
                      expectedOutcome: record.expectedOutcome,
                      assignedDepartments: record.assignedDepartments?.map((d) => d._id),
                      coordinatingDepartments: record.coordinatingDepartments?.map((d) => d._id),
                      bghInCharge: record.bghInCharge?.map((u) => u._id),
                      expectedRange: [
                        record.startDate ? dayjs(record.startDate) : dayjs(record.expectedDeadline),
                        record.expectedDeadline ? dayjs(record.expectedDeadline) : dayjs(),
                      ],
                      actualCompletedDate: record.actualCompletedDate ? dayjs(record.actualCompletedDate) : null,
                      status: record.status || 'IN_PROGRESS',
                      pauseReason: record.pauseReason || '',
                      manualRemark: record.manualRemark,
                    });
                    setCreateItemModalVisible(true);
                  }}
                />
              </Tooltip>
            )}

            {/* Nút Xóa chỉ dành cho Manager */}
            {isManager && (
              <Popconfirm
                title="Xóa nhiệm vụ này khỏi kế hoạch quý?"
                onConfirm={() => handleDeleteItem(record._id)}
                okText="Xóa"
                cancelText="Hủy"
                okButtonProps={{ danger: true }}
              >
                <Tooltip title="Xóa nhiệm vụ">
                  <Button
                    type="text"
                    size="small"
                    className="w-7 h-7 flex items-center justify-center p-0 rounded-lg hover:bg-red-50 text-red-500 border border-transparent hover:border-red-200 transition-colors"
                    icon={<DeleteOutlined className="text-red-500 text-sm" />}
                  />
                </Tooltip>
              </Popconfirm>
            )}
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="w-full max-w-full px-2 sm:px-4 md:px-6 py-4 space-y-4 overflow-x-hidden">
      <style>{tableScrollStyles}</style>
      {/* Header & Tiêu đề phân hệ */}
      <div className="bg-white p-3.5 sm:p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 sm:gap-4 min-w-0 max-w-full overflow-hidden">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 sm:p-2.5 bg-blue-100 text-blue-700 rounded-xl shrink-0">
              <CalendarOutlined className="text-lg sm:text-xl" />
            </span>
            <div className="min-w-0">
              <Title level={4} className="!mb-0 text-slate-800 text-base sm:text-lg break-words">
                Kế Hoạch Quý & Theo Dõi Tiến Độ
              </Title>
              <Text className="text-xs text-slate-500 hidden sm:block">
                Theo dõi thực hiện công tác trọng tâm theo Quý, phân công BGH chỉ đạo và tự động nhận xét tiến độ
              </Text>
            </div>
          </div>
        </div>

        {/* Thanh tác vụ chính: Bố trí gọn gàng, chia khối rõ ràng trên Desktop & Mobile */}
        <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto justify-start xl:justify-end min-w-0 max-w-full">
          {/* Nhóm chọn Năm & Kế hoạch quý */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto min-w-0 max-w-full">
            {/* Bộ lọc Năm / Năm học của kế hoạch */}
            <Select
              placeholder="Tất cả các năm"
              allowClear
              value={filterYear}
              onChange={(val) => {
                setFilterYear(val);
                if (val) {
                  const plansInYear = plans.filter(
                    (p) => (p.academicYear && p.academicYear.includes(val)) || (p.year && String(p.year) === String(val))
                  );
                  if (plansInYear.length > 0 && !plansInYear.some((p) => p._id === selectedPlanId)) {
                    setSelectedPlanId(plansInYear[0]._id);
                  }
                }
              }}
              className="w-full sm:w-36 shrink-0 quarterly-plan-select"
              dropdownStyle={{ maxWidth: 'calc(100vw - 24px)' }}
              size="middle"
            >
              {availableYears.map((yr) => (
                <Option key={yr} value={yr}>
                  {yr.includes('-') ? `NH ${yr}` : `Năm ${yr}`}
                </Option>
              ))}
            </Select>

            {/* Bộ chọn Kế hoạch quý - Tìm kiếm thông minh showSearch */}
            <Select
              showSearch
              placeholder="Tìm chọn kế hoạch quý..."
              value={selectedPlanId}
              onChange={(val) => setSelectedPlanId(val)}
              filterOption={safeFilterOption}
              className="w-full sm:w-64 md:w-72 min-w-0 quarterly-plan-select"
              dropdownStyle={{ maxWidth: 'calc(100vw - 24px)' }}
              size="middle"
            >
              {filteredPlans.map((p) => (
                <Option key={p._id} value={p._id}>
                  {`${p.title} (Quý ${p.quarter})`}
                </Option>
              ))}
            </Select>
          </div>

          {/* Nhóm nút tác vụ: Xuất, Import, Tạo KH, Thêm Nhiệm vụ */}
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-start sm:justify-end">
            <Button
              icon={<BarChartOutlined />}
              disabled={!selectedPlanId}
              onClick={() => {
                setDeptStatsKeyword('');
                setDeptStatsFilter('ALL');
                setDeptStatsModalVisible(true);
              }}
              className="rounded-lg text-purple-700 border-purple-300 hover:text-purple-600 hover:border-purple-400 bg-purple-50 text-xs sm:text-sm font-medium"
            >
              Thống kê theo đơn vị
            </Button>

            <Button
              icon={<DownloadOutlined />}
              disabled={!selectedPlanId}
              onClick={handleExportExcel}
              className="rounded-lg text-emerald-700 border-emerald-300 hover:text-emerald-600 hover:border-emerald-400 bg-emerald-50 text-xs sm:text-sm font-medium"
            >
              Xuất Excel
            </Button>

            {isManager && (
              <>
                <Button
                  icon={<FileExcelOutlined />}
                  disabled={!selectedPlanId}
                  onClick={() => {
                    setImportedPreviewList([]);
                    setImportModalVisible(true);
                  }}
                  className="rounded-lg text-blue-700 border-blue-300 hover:text-blue-600 hover:border-blue-400 bg-blue-50 text-xs sm:text-sm font-medium"
                >
                  Import Excel
                </Button>

                <Button
                  type="default"
                  icon={<PlusOutlined />}
                  onClick={() => {
                    planForm.resetFields();
                    setCreatePlanModalVisible(true);
                  }}
                  className="rounded-lg border-slate-300 text-slate-700 hover:border-blue-500 hover:text-blue-600 text-xs sm:text-sm font-medium"
                >
                  Tạo KH mới
                </Button>

                <Button
                  type="primary"
                  icon={<PlusOutlined />}
                  disabled={!selectedPlanId}
                  onClick={() => {
                    setEditingItem(null);
                    setUploadedFiles([]);
                    const defaultGroup = "I. CÔNG TÁC CHÍNH TRỊ - TƯ TƯỞNG";
                    const nextOrder = getNextOrderForGroup(defaultGroup);
                    itemForm.resetFields();
                    itemForm.setFieldsValue({
                      groupName: defaultGroup,
                      order: nextOrder,
                    });
                    setCreateItemModalVisible(true);
                  }}
                  className="bg-blue-600 hover:bg-blue-500 rounded-lg shadow-sm text-xs sm:text-sm font-medium"
                >
                  Thêm Nhiệm vụ
                </Button>

                <Tooltip title="Quét nhiệm vụ gần/đến/quá hạn và gửi email cho Cấp trưởng & BGH phụ trách, tạo chuông thông báo">
                  <Button
                    icon={<BellOutlined />}
                    loading={triggeringReminders}
                    onClick={handleTriggerReminders}
                    className="rounded-lg text-amber-700 border-amber-300 hover:text-amber-600 hover:border-amber-400 bg-amber-50 text-xs sm:text-sm font-medium"
                  >
                    Gửi nhắc nhở
                  </Button>
                </Tooltip>
              </>
            )}

            <Tooltip title="Làm mới dữ liệu">
              <Button
                icon={<ReloadOutlined />}
                onClick={() => {
                  if (selectedPlanId) loadPlanDetail(selectedPlanId);
                  else loadPlans();
                }}
                className="rounded-lg shrink-0 border-slate-300 hover:border-blue-500"
              />
            </Tooltip>
          </div>
        </div>
      </div>

      {/* Thống kê tiến độ nhanh: 5 thẻ chia đều 5 cột trên Desktop lớn - Có thể nhấp để lọc danh sách */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* Thẻ 1: Tổng nhiệm vụ (Bấm vào để hiển thị tất cả) */}
        <Card
          onClick={() => setFilterStatus(null)}
          className={`rounded-xl shadow-xs border transition-all p-0 cursor-pointer hover:shadow-sm ${
            filterStatus === null
              ? 'border-blue-500 bg-blue-50/20 ring-2 ring-blue-400/30'
              : 'border-slate-200 hover:border-blue-300'
          }`}
        >
          <Statistic
            title={<span className="text-[11px] sm:text-xs text-slate-500 font-semibold uppercase tracking-wider">Tổng nhiệm vụ</span>}
            value={statistics.total}
            valueStyle={{ color: '#1e293b', fontWeight: 'bold', fontSize: '1.4rem' }}
            prefix={<FileDoneOutlined className="text-blue-600 text-lg mr-1.5" />}
          />
        </Card>

        {/* Thẻ 2: Đúng / Trước hạn */}
        <Card
          onClick={() => setFilterStatus((prev) => (prev === 'ON_TIME_OR_EARLY' ? null : 'ON_TIME_OR_EARLY'))}
          className={`rounded-xl shadow-xs border transition-all p-0 cursor-pointer hover:shadow-sm ${
            filterStatus === 'ON_TIME_OR_EARLY'
              ? 'border-emerald-500 bg-emerald-50/30 ring-2 ring-emerald-400/30'
              : 'border-slate-200 hover:border-emerald-300'
          }`}
        >
          <Statistic
            title={<span className="text-[11px] sm:text-xs text-emerald-600 font-semibold uppercase tracking-wider">Đúng / Trước hạn</span>}
            value={statistics.onTime}
            valueStyle={{ color: '#16a34a', fontWeight: 'bold', fontSize: '1.4rem' }}
            prefix={<CheckCircleOutlined className="text-emerald-500 text-lg mr-1.5" />}
          />
        </Card>

        {/* Thẻ 3: Đang triển khai */}
        <Card
          onClick={() => setFilterStatus((prev) => (prev === 'IN_PROGRESS' ? null : 'IN_PROGRESS'))}
          className={`rounded-xl shadow-xs border transition-all p-0 cursor-pointer hover:shadow-sm ${
            filterStatus === 'IN_PROGRESS'
              ? 'border-blue-500 bg-blue-50/30 ring-2 ring-blue-400/30'
              : 'border-slate-200 hover:border-blue-300'
          }`}
        >
          <Statistic
            title={<span className="text-[11px] sm:text-xs text-blue-600 font-semibold uppercase tracking-wider">Đang triển khai</span>}
            value={statistics.inProgress}
            valueStyle={{ color: '#2563eb', fontWeight: 'bold', fontSize: '1.4rem' }}
            prefix={<ClockCircleOutlined className="text-blue-500 text-lg mr-1.5" />}
          />
        </Card>

        {/* Thẻ 4: Trễ / Quá hạn */}
        <Card
          onClick={() => setFilterStatus((prev) => (prev === 'LATE_OR_OVERDUE' ? null : 'LATE_OR_OVERDUE'))}
          className={`rounded-xl shadow-xs border transition-all p-0 cursor-pointer hover:shadow-sm ${
            filterStatus === 'LATE_OR_OVERDUE'
              ? 'border-red-500 bg-red-50/30 ring-2 ring-red-400/30'
              : 'border-slate-200 hover:border-red-300'
          }`}
        >
          <Statistic
            title={<span className="text-[11px] sm:text-xs text-red-600 font-semibold uppercase tracking-wider">Trễ / Quá hạn</span>}
            value={statistics.overdue}
            valueStyle={{ color: '#dc2626', fontWeight: 'bold', fontSize: '1.4rem' }}
            prefix={<ExclamationCircleOutlined className="text-red-500 text-lg mr-1.5" />}
          />
        </Card>

        {/* Thẻ 5: Đã hoàn thành */}
        <Card
          onClick={() => setFilterStatus((prev) => (prev === 'COMPLETED' ? null : 'COMPLETED'))}
          className={`rounded-xl shadow-xs border transition-all p-0 col-span-2 sm:col-span-1 cursor-pointer hover:shadow-sm ${
            filterStatus === 'COMPLETED'
              ? 'border-teal-500 bg-teal-50/30 ring-2 ring-teal-400/30'
              : 'border-slate-200 hover:border-teal-300'
          }`}
        >
          <Statistic
            title={<span className="text-[11px] sm:text-xs text-teal-700 font-semibold uppercase tracking-wider">Đã hoàn thành</span>}
            value={statistics.completed}
            suffix={<span className="text-sm font-semibold text-slate-400">/ {statistics.total}</span>}
            valueStyle={{ color: '#0f766e', fontWeight: 'bold', fontSize: '1.4rem' }}
            prefix={<CheckCircleOutlined className="text-teal-600 text-lg mr-1.5" />}
          />
        </Card>
      </div>

      {/* Thanh bộ lọc & Tìm kiếm thông minh */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl shadow-xs border border-slate-200">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          {/* Cột tìm từ khóa: 7/12 desktop */}
          <div className="md:col-span-7">
            <Input
              placeholder="Tìm nhanh nội dung công việc, sản phẩm đầu ra, lý do..."
              allowClear
              prefix={<SearchOutlined className="text-slate-400" />}
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              className="w-full rounded-lg"
              size="middle"
            />
          </div>

          {/* Cột chọn khoảng ngày: 5/12 desktop */}
          <div className="md:col-span-5">
            <DatePicker.RangePicker
              placeholder={['Từ ngày', 'Đến ngày']}
              format="DD/MM/YYYY"
              allowClear
              value={searchDateRange}
              onChange={(dates) => setSearchDateRange(dates)}
              className="w-full rounded-lg"
              size="middle"
            />
          </div>

          {/* Dòng thứ 2: Các bộ lọc danh mục */}
          <div className="md:col-span-12 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-semibold text-slate-500 shrink-0">Lọc theo:</span>

            <Select
              showSearch
              placeholder="Tất cả đơn vị (Chủ trì & Phối hợp)"
              allowClear
              value={filterDepartment}
              onChange={(val) => setFilterDepartment(val)}
              options={departmentSelectOptions}
              filterOption={safeFilterOption}
              className="w-full sm:w-auto sm:flex-1 sm:min-w-[200px] quarterly-plan-select"
              dropdownStyle={{ maxWidth: 'calc(100vw - 24px)' }}
              size="middle"
            />

            <Select
              showSearch
              placeholder="Tất cả Ban Giám hiệu"
              allowClear
              value={filterBgh}
              onChange={(val) => setFilterBgh(val)}
              options={bghSelectOptions}
              filterOption={safeFilterOption}
              className="w-full sm:w-auto sm:flex-1 sm:min-w-[180px] quarterly-plan-select"
              dropdownStyle={{ maxWidth: 'calc(100vw - 24px)' }}
              size="middle"
            />

            <Select
              placeholder="Trạng thái thực hiện / nhận xét"
              allowClear
              value={filterStatus}
              onChange={(val) => setFilterStatus(val)}
              className="w-full sm:w-60 quarterly-plan-select"
              dropdownStyle={{ maxWidth: 'calc(100vw - 24px)' }}
              size="middle"
            >
              <Option value="ON_TIME_OR_EARLY">Đúng / Trước hạn</Option>
              <Option value="IN_PROGRESS">Đang triển khai / Đang thực hiện</Option>
              <Option value="LATE_OR_OVERDUE">Trễ / Quá hạn</Option>
              <Option value="COMPLETED">Đã hoàn thành</Option>
              <Option value="NOT_STARTED">Chưa làm</Option>
              <Option value="PAUSED">Tạm dừng</Option>
              <Option value="ON_TIME">Đúng hạn</Option>
              <Option value="EARLY">Trước hạn</Option>
              <Option value="LATE">Trễ hạn</Option>
              <Option value="OVERDUE">Quá hạn</Option>
            </Select>

            {(filterDepartment || filterBgh || filterStatus || searchKeyword || searchDateRange) && (
              <Button
                size="middle"
                onClick={() => {
                  setFilterDepartment(null);
                  setFilterBgh(null);
                  setFilterStatus(null);
                  setSearchKeyword('');
                  setSearchDateRange(null);
                }}
                className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 rounded-lg shrink-0"
              >
                Xóa lọc
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Hiển thị Danh Sách Nhiệm Vụ Gom Nhóm */}
      <Card
        title={
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
              <span className="font-bold text-sm sm:text-base text-slate-800 break-words">
                {currentPlan?.title || 'Bảng Tổng Hợp Kế Hoạch Quý'}
              </span>
              {currentPlan && (
                <Tag color="blue" className="font-bold text-[11px] sm:text-xs mr-0">
                  NH {currentPlan.academicYear} • Quý {currentPlan.quarter}
                </Tag>
              )}
            </div>

            {/* Nhóm nút tác vụ trên Header Bảng: Thu gọn / Mở rộng tất cả & Sửa/Xóa KH */}
            <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-auto">
              {groupedTasks.length > 0 && (
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  <Button
                    size="small"
                    type="text"
                    onClick={expandAllGroups}
                    className="text-xs text-slate-700 hover:text-blue-600 px-2 h-7 font-medium"
                    title="Mở rộng tất cả các nhóm nhiệm vụ"
                  >
                    Mở rộng tất cả
                  </Button>
                  <span className="text-slate-300">|</span>
                  <Button
                    size="small"
                    type="text"
                    onClick={collapseAllGroups}
                    className="text-xs text-slate-700 hover:text-blue-600 px-2 h-7 font-medium"
                    title="Thu gọn tất cả các nhóm nhiệm vụ để xem danh mục nhanh"
                  >
                    Thu gọn tất cả
                  </Button>
                </div>
              )}

              {/* Nút Chỉnh sửa & Xóa Kế hoạch quý hiện tại cho Manager */}
              {isManager && currentPlan && (
                <>
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => {
                      setEditingPlan(currentPlan);
                      planForm.setFieldsValue({
                        title: currentPlan.title,
                        academicYear: currentPlan.academicYear,
                        year: currentPlan.year,
                        quarter: currentPlan.quarter,
                        dateRange: currentPlan.startDate && currentPlan.endDate
                          ? [dayjs(currentPlan.startDate), dayjs(currentPlan.endDate)]
                          : null,
                        note: currentPlan.note,
                      });
                      setCreatePlanModalVisible(true);
                    }}
                    className="text-xs text-blue-600 border-blue-300 hover:text-blue-500 rounded-md h-7"
                  >
                    Sửa KH
                  </Button>

                  <Popconfirm
                    title="Xác nhận xóa Kế hoạch quý này?"
                    description="Toàn bộ nhiệm vụ trong kế hoạch cũng sẽ bị xóa vĩnh viễn!"
                    onConfirm={() => handleDeletePlan(currentPlan._id)}
                    okText="Xóa luôn"
                    cancelText="Hủy"
                    okButtonProps={{ danger: true }}
                  >
                    <Button
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      className="text-xs rounded-md h-7"
                    >
                      Xóa KH
                    </Button>
                  </Popconfirm>
                </>
              )}
            </div>
          </div>
        }
        className="rounded-2xl shadow-xs border-slate-200 overflow-hidden"
      >
        {/* Thanh tác vụ hàng loạt khi Manager chọn các dòng nhiệm vụ */}
        {isManager && selectedRowKeys.length > 0 && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl flex flex-wrap items-center justify-between gap-3 animate-fade-in shadow-2xs">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
              <span className="text-sm font-semibold text-red-900">
                Đã chọn <span className="underline font-bold text-red-600">{selectedRowKeys.length}</span> nhiệm vụ
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="small"
                onClick={() => setSelectedRowKeys([])}
                className="text-xs text-slate-600 border-slate-300 hover:text-slate-800"
              >
                Bỏ chọn tất cả
              </Button>
              <Popconfirm
                title={`Xóa ${selectedRowKeys.length} nhiệm vụ đã chọn?`}
                description="Các công việc được tạo tự động liên quan cũng sẽ được xóa."
                onConfirm={handleBatchDeleteItems}
                okText="Xác nhận xóa"
                cancelText="Hủy"
                okButtonProps={{ danger: true, loading: batchDeleting }}
              >
                <Button
                  size="small"
                  type="primary"
                  danger
                  loading={batchDeleting}
                  icon={<DeleteOutlined />}
                  className="text-xs font-medium shadow-2xs"
                >
                  Xóa {selectedRowKeys.length} nhiệm vụ đã chọn
                </Button>
              </Popconfirm>
            </div>
          </div>
        )}

        {groupedTasks.length === 0 ? (
          <div className="text-center py-10 text-slate-400 text-sm">
            Chưa có nhiệm vụ nào trong kế hoạch này
          </div>
        ) : (
          <div className="space-y-4">
            {groupedTasks.map((group, gIdx) => {
              const isCollapsed = !!collapsedGroups[group.groupName];
              return (
                <div key={gIdx} className="space-y-2">
                  {/* TIÊU ĐỀ NHÓM NHIỆM VỤ NỔI BẬT - CÓ THỂ NHẤP ĐỂ THU GỌN / MỞ RỘNG */}
                  <div
                    onClick={() => toggleCollapseGroup(group.groupName)}
                    className="flex items-center justify-between px-3 py-2.5 bg-gradient-to-r from-blue-50 to-indigo-50/70 border-l-4 border-blue-600 rounded-r-lg cursor-pointer select-none hover:from-blue-100/70 hover:to-indigo-100/70 transition-all shadow-2xs group"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <div className="w-5 h-5 rounded flex items-center justify-center text-blue-600 group-hover:scale-110 transition-transform shrink-0">
                        {isCollapsed ? <RightOutlined className="text-xs" /> : <DownOutlined className="text-xs" />}
                      </div>
                      <span className="font-bold text-sm sm:text-base text-blue-900 uppercase tracking-wide break-words min-w-0">
                        {group.groupName}
                      </span>
                      <span className="text-xs text-blue-600 font-semibold bg-white px-2 py-0.5 rounded-full border border-blue-200 shadow-2xs shrink-0">
                        {group.items.length} nhiệm vụ
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-slate-500 group-hover:text-blue-700">
                      <span className="hidden sm:inline font-medium">
                        {isCollapsed ? 'Nhấp để mở rộng' : 'Nhấp để thu gọn'}
                      </span>
                      {isCollapsed ? (
                        <DownOutlined className="text-xs" />
                      ) : (
                        <UpOutlined className="text-xs" />
                      )}
                    </div>
                  </div>

                  {/* NỘI DUNG DANH SÁCH NHIỆM VỤ THUỘC NHÓM (ẨN KHI BỊ THU GỌN) */}
                  {!isCollapsed && (
                    <>

                {/* Mobile View: Dạng thẻ tối ưu trên màn hình nhỏ */}
                <div className="block md:hidden space-y-3">
                  {group.items.map((record, idx) => {
                    const meta = REMARK_STATUS_MAP[record.autoRemarkStatus] || REMARK_STATUS_MAP.NOT_STARTED;
                    const isSelected = selectedRowKeys.includes(record._id);
                    return (
                      <div
                        key={record._id}
                        onClick={(e) => {
                          if (e.target.closest('button') || e.target.closest('a') || e.target.closest('.ant-popover') || e.target.closest('.ant-checkbox-wrapper')) {
                            return;
                          }
                          setDetailItem(record);
                          setDetailModalVisible(true);
                        }}
                        className={`p-3.5 rounded-xl border bg-white space-y-2 shadow-xs cursor-pointer transition-all ${
                          isSelected ? 'border-red-400 bg-red-50/20' : 'border-slate-200 hover:border-blue-300'
                        }`}
                      >
                        {/* Thứ tự & Trạng thái */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {isManager && (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  if (e.target.checked) {
                                    setSelectedRowKeys((prev) => [...prev, record._id]);
                                  } else {
                                    setSelectedRowKeys((prev) => prev.filter((k) => k !== record._id));
                                  }
                                }}
                                className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                              />
                            )}
                            <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded leading-tight">
                              #{idx + 1}
                            </span>
                          </div>
                          <div
                            className="px-2 py-0.5 rounded text-[11px] font-semibold border flex items-center gap-1 shrink-0"
                            style={{
                              backgroundColor: meta.bg,
                              borderColor: meta.border,
                              color: meta.textColor,
                            }}
                          >
                            {meta.icon}
                            <span>{meta.label}</span>
                          </div>
                        </div>

                        {/* Đầu việc */}
                        <div className="font-semibold text-slate-800 text-sm leading-snug break-words">
                          {record.taskContent}
                        </div>

                        {/* Trình tự thực hiện */}
                        {record.expectedOutcome && (
                          <div className="text-xs text-slate-500 break-words">
                            <span className="font-medium text-slate-600">Trình tự thực hiện:</span> {record.expectedOutcome}
                          </div>
                        )}

                        {/* Kết quả đầu ra (Phụ lục 3) */}
                        {record.outputResult && (
                          <div className="text-xs text-emerald-700 space-y-1">
                            <span className="font-medium text-slate-600 block">Kết quả đầu ra (PL3):</span>
                            <Tag color="green" className="mr-0 font-medium text-[11px] whitespace-normal break-words max-w-full h-auto py-0.5 leading-snug">
                              {record.outputResult}
                            </Tag>
                          </div>
                        )}

                        {/* Tệp đính kèm */}
                        {renderFileList(record.files)}

                        {/* Đơn vị phân công */}
                        <div className="text-xs space-y-1 pt-1 border-t border-slate-100">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="text-slate-400 font-medium">Chủ trì:</span>
                            {record.assignedDepartments && record.assignedDepartments.length > 0 ? (
                              record.assignedDepartments.map((d) => (
                                <Tag color="cyan" key={d._id} className="text-[11px] mr-0 whitespace-normal break-words max-w-full h-auto py-0.5 leading-snug">
                                  {d.departmentName}
                                </Tag>
                              ))
                            ) : (
                              <span className="text-slate-400 italic">Chưa phân công</span>
                            )}
                          </div>

                          {record.coordinatingDepartments && record.coordinatingDepartments.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-slate-400 font-medium">Phối hợp:</span>
                              {record.coordinatingDepartments.map((d) => (
                                <Tag key={d._id} className="text-[11px] text-slate-500 mr-0 whitespace-normal break-words max-w-full h-auto py-0.5 leading-snug">
                                  {d.departmentName}
                                </Tag>
                              ))}
                            </div>
                          )}

                          {record.bghInCharge && record.bghInCharge.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-slate-400 font-medium">BGH:</span>
                              {record.bghInCharge.map((u) => (
                                <Tag color="purple" key={u._id} className="text-[11px] mr-0 whitespace-normal break-words max-w-full h-auto py-0.5 leading-snug">
                                  {u.name}
                                </Tag>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Trạng thái & Lý do tạm dừng nếu có */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-slate-400 text-xs">Trạng thái:</span>
                          {(() => {
                            const opt = STATUS_OPTIONS.find((s) => s.value === record.status) || STATUS_OPTIONS[0];
                            if (record.status === 'PAUSED' && record.pauseReason) {
                              return (
                                <Tooltip title={`Lý do: ${record.pauseReason}`}>
                                  <Tag color={opt.color} className="text-[11px] font-semibold mr-0 whitespace-normal break-words max-w-full h-auto py-0.5 leading-snug">
                                    {opt.label} ({record.pauseReason})
                                  </Tag>
                                </Tooltip>
                              );
                            }
                            return (
                              <Tag color={opt.color} className="text-[11px] font-semibold mr-0 whitespace-normal break-words max-w-full h-auto py-0.5 leading-snug">
                                {opt.label}
                              </Tag>
                            );
                          })()}
                        </div>

                        {/* Thời hạn & Thao tác */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-2 border-t border-slate-100 text-xs gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-slate-400">Hạn HT: </span>
                            <span className="font-semibold text-slate-700">
                              {record.startDate && record.expectedDeadline
                                ? `${dayjs(record.startDate).format('DD/MM')} - ${dayjs(record.expectedDeadline).format('DD/MM/YYYY')}`
                                : (record.expectedDeadline ? dayjs(record.expectedDeadline).format('DD/MM/YYYY') : '—')}
                            </span>
                            {record.actualCompletedDate && (
                              <Tag color="green" className="text-[11px] font-bold mr-0">
                                HT: {dayjs(record.actualCompletedDate).format('DD/MM/YYYY')}
                              </Tag>
                            )}
                          </div>

                          <div className="flex items-center gap-1 flex-wrap justify-end">
                            {!record.actualCompletedDate && isManager && (
                              <Button
                                size="small"
                                type="dashed"
                                icon={<AuditOutlined />}
                                onClick={() => {
                                  setProgressItem(record);
                                  progressForm.setFieldsValue({
                                    progressPercent: record.progressPercent || 0,
                                    actualCompletedDate: record.actualCompletedDate ? dayjs(record.actualCompletedDate) : dayjs(),
                                    status: record.status || 'IN_PROGRESS',
                                    pauseReason: record.pauseReason || '',
                                  });
                                  setProgressModalVisible(true);
                                }}
                                className="text-[11px] text-blue-600 border-blue-300 h-7 px-2"
                              >
                                Cập nhật
                              </Button>
                            )}

                            {/* Nút Xem chi tiết */}
                            {(isManager || isLeader) && (
                              <Tooltip title="Xem chi tiết">
                                <Button
                                  type="text"
                                  size="small"
                                  className="w-7 h-7 flex items-center justify-center p-0 rounded-lg hover:bg-emerald-50 text-emerald-600 border border-transparent hover:border-emerald-200"
                                  icon={<EyeOutlined className="text-emerald-600" />}
                                  onClick={() => {
                                    setDetailItem(record);
                                    setDetailModalVisible(true);
                                  }}
                                />
                              </Tooltip>
                            )}

                            {/* Nút Xem lịch sử thay đổi */}
                            <Tooltip title="Xem lịch sử">
                              <Button
                                type="text"
                                size="small"
                                className="w-7 h-7 flex items-center justify-center p-0 rounded-lg hover:bg-purple-50 text-purple-600 border border-transparent hover:border-purple-200"
                                icon={<HistoryOutlined className="text-purple-600" />}
                                onClick={() => {
                                  setHistoryItem(record);
                                  setHistoryModalVisible(true);
                                }}
                              />
                            </Tooltip>

                            {/* Nút Nộp báo cáo */}
                            {(isLeader || isManager) && (
                              <Tooltip title="Nộp báo cáo trực tuyến">
                                <Button
                                  type="text"
                                  size="small"
                                  className="w-7 h-7 flex items-center justify-center p-0 rounded-lg hover:bg-blue-50 text-blue-600 border border-transparent hover:border-blue-200"
                                  icon={<SendOutlined className="text-blue-600" />}
                                  onClick={() => navigate('/online-records/submit')}
                                />
                              </Tooltip>
                            )}

                            {isManager && (
                              <>
                                <Tooltip title="Chỉnh sửa nhiệm vụ">
                                  <Button
                                    type="text"
                                    size="small"
                                    className="w-7 h-7 flex items-center justify-center p-0 rounded-lg hover:bg-amber-50 text-amber-600 border border-transparent hover:border-amber-200"
                                    icon={<EditOutlined className="text-amber-600" />}
                                    onClick={() => {
                                      setEditingItem(record);
                                      setUploadedFiles(record.files || []);
                                      itemForm.setFieldsValue({
                                        groupName: record.groupName,
                                        order: record.order,
                                        taskContent: record.taskContent,
                                        expectedOutcome: record.expectedOutcome,
                                        outputResult: record.outputResult || record.expectedOutcome || '',
                                        assignedDepartments: record.assignedDepartments?.map((d) => d._id),
                                        coordinatingDepartments: record.coordinatingDepartments?.map((d) => d._id),
                                        bghInCharge: record.bghInCharge?.map((u) => u._id),
                                        expectedRange: [
                                          record.startDate ? dayjs(record.startDate) : dayjs(record.expectedDeadline),
                                          record.expectedDeadline ? dayjs(record.expectedDeadline) : dayjs(),
                                        ],
                                        actualCompletedDate: record.actualCompletedDate ? dayjs(record.actualCompletedDate) : null,
                                        status: record.status || 'IN_PROGRESS',
                                        pauseReason: record.pauseReason || '',
                                        manualRemark: record.manualRemark,
                                      });
                                      setCreateItemModalVisible(true);
                                    }}
                                  />
                                </Tooltip>
                                <Popconfirm
                                  title="Xóa nhiệm vụ này?"
                                  onConfirm={() => handleDeleteItem(record._id)}
                                  okText="Xóa"
                                  cancelText="Hủy"
                                  okButtonProps={{ danger: true }}
                                >
                                  <Tooltip title="Xóa nhiệm vụ">
                                    <Button
                                      type="text"
                                      size="small"
                                      className="w-7 h-7 flex items-center justify-center p-0 rounded-lg hover:bg-red-50 text-red-500 border border-transparent hover:border-red-200"
                                      icon={<DeleteOutlined className="text-red-500" />}
                                    />
                                  </Tooltip>
                                </Popconfirm>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop View: Table danh sách thuộc nhóm - Luôn có thanh trượt ngang khi vượt màn hình và cố định cột Thao tác */}
                <div className="hidden md:block w-full">
                  <Table
                    rowKey="_id"
                    columns={columns}
                    dataSource={group.items}
                    loading={loading}
                    pagination={false}
                    bordered
                    size="middle"
                    scroll={{ x: 1550 }}
                    rowSelection={
                      isManager
                        ? {
                            selectedRowKeys,
                            onChange: (keys) => {
                              // Giữ lại các key của nhóm khác, cập nhật key của nhóm hiện tại
                              const currentGroupIds = new Set(group.items.map((i) => i._id));
                              setSelectedRowKeys((prev) => {
                                const remaining = prev.filter((k) => !currentGroupIds.has(k));
                                return [...remaining, ...keys];
                              });
                            },
                          }
                        : undefined
                    }
                    className="rounded-lg quarterly-plan-table"
                    rowClassName="cursor-pointer hover:bg-blue-50/40 transition-colors"
                    onRow={(record) => ({
                      onClick: (e) => {
                        // Tránh trigger khi người dùng click vào checkbox, nút, link file, popconfirm hoặc input
                        if (
                          e.target.closest('button') ||
                          e.target.closest('a') ||
                          e.target.closest('.ant-popover') ||
                          e.target.closest('.ant-select') ||
                          e.target.closest('.ant-checkbox-wrapper') ||
                          e.target.closest('.ant-table-selection-column')
                        ) {
                          return;
                        }
                        setDetailItem(record);
                        setDetailModalVisible(true);
                      },
                    })}
                  />
                </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* MODAL 1: Tạo / Sửa Kế hoạch quý */}
      <Modal
        title={
          <span className="font-bold text-base text-blue-900">
            {editingPlan ? 'Chỉnh Sửa Kế Hoạch Quý' : 'Tạo Kế Hoạch Quý Mới'}
          </span>
        }
        open={createPlanModalVisible}
        onCancel={() => {
          setCreatePlanModalVisible(false);
          setEditingPlan(null);
        }}
        onOk={() => planForm.submit()}
        okText={editingPlan ? 'Lưu Thay Đổi' : 'Tạo Kế hoạch'}
        cancelText="Hủy"
        width="95%"
        style={{ maxWidth: 550 }}
        centered
      >
        <Form form={planForm} layout="vertical" onFinish={handleSavePlan} className="pt-2">
          <Form.Item
            name="title"
            label="Tiêu đề Kế hoạch quý"
            rules={[{ required: true, message: 'Vui lòng nhập tên kế hoạch' }]}
            initialValue="Kế hoạch công tác Quý I năm học 2026 - 2027"
          >
            <Input placeholder="Ví dụ: Kế hoạch công tác Quý I..." />
          </Form.Item>

          <Row gutter={[12, 12]}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="academicYear"
                label="Năm học"
                rules={[{ required: true }]}
                initialValue="2026-2027"
              >
                <Input placeholder="2026-2027" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="quarter"
                label="Quý thực hiện"
                rules={[{ required: true }]}
                initialValue={1}
              >
                <Select>
                  <Option value={1}>Quý I</Option>
                  <Option value={2}>Quý II</Option>
                  <Option value={3}>Quý III</Option>
                  <Option value={4}>Quý IV</Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="dateRange" label="Khoảng thời gian thực hiện">
            <DatePicker.RangePicker className="w-full" format="DD/MM/YYYY" />
          </Form.Item>

          <Form.Item name="note" label="Ghi chú thêm">
            <TextArea rows={2} placeholder="Nội dung căn cứ, chỉ đạo..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL 2: Thêm / Sửa nhiệm vụ trong kế hoạch quý */}
      <Modal
        title={
          <span className="font-bold text-base text-blue-900">
            {editingItem ? 'Chỉnh Sửa Nhiệm Vụ Kế Hoạch Quý' : 'Thêm Nhiệm Vụ Mới Vào Kế Hoạch Quý'}
          </span>
        }
        open={createItemModalVisible}
        onCancel={() => setCreateItemModalVisible(false)}
        onOk={() => itemForm.submit()}
        okText="Lưu Nhiệm Vụ"
        cancelText="Hủy"
        width="95%"
        style={{ maxWidth: 750 }}
        centered
      >
        <Form form={itemForm} layout="vertical" onFinish={handleSaveItem} className="pt-2">
          <Row gutter={[12, 12]}>
            <Col xs={24} sm={18}>
              <Form.Item
                name="groupName"
                label="Nhóm nhiệm vụ / Trục kết quả"
                rules={[{ required: true, message: 'Vui lòng chọn hoặc nhập nhóm nhiệm vụ' }]}
                initialValue="I. CÔNG TÁC CHÍNH TRỊ - TƯ TƯỞNG"
              >
                <Select
                  showSearch
                  allowClear
                  placeholder="Chọn nhóm nhiệm vụ hoặc nhập nhóm mới..."
                  options={groupSelectOptions}
                  filterOption={safeFilterOption}
                  onChange={(val) => {
                    // Khi chọn hoặc đổi nhóm công việc, tự động tính STT tiếp theo trong nhóm đó (nếu đang tạo mới)
                    if (!editingItem) {
                      const nextOrd = getNextOrderForGroup(val);
                      itemForm.setFieldsValue({ order: nextOrd });
                    }
                  }}
                  dropdownRender={(menu) => (
                    <div>
                      {menu}
                      <Divider className="my-1" />
                      <div className="px-3 py-1.5 text-xs text-slate-400 italic">
                        Có thể chọn trong danh sách hoặc gõ trực tiếp tên nhóm mới
                      </div>
                    </div>
                  )}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={6}>
              <Form.Item name="order" label="Thứ tự (STT)" initialValue={1}>
                <InputNumber min={1} className="w-full" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="taskContent"
            label="Đầu việc"
            rules={[{ required: true, message: 'Vui lòng nhập đầu việc' }]}
          >
            <TextArea rows={3} placeholder="Nội dung chi tiết đầu việc cần triển khai..." />
          </Form.Item>

          <Form.Item name="expectedOutcome" label="Trình tự thực hiện">
            <Input placeholder="Ví dụ: Bước 1: Xây dựng dự thảo; Bước 2: Họp lấy ý kiến; Bước 3: Ban hành..." />
          </Form.Item>

          <Form.Item
            noStyle
            shouldUpdate={(prevValues, currentValues) => prevValues.outputResult !== currentValues.outputResult}
          >
            {({ getFieldValue }) => {
              const currentOutput = getFieldValue('outputResult');
              const options = [
                ...OUTPUT_RESULT_OPTIONS.map((opt) => ({ value: opt, label: opt })),
                ...(currentOutput && !OUTPUT_RESULT_OPTIONS.includes(currentOutput)
                  ? [{ value: currentOutput, label: currentOutput }]
                  : []),
              ];

              return (
                <Form.Item
                  name="outputResult"
                  label="Kết quả đầu ra / Sản phẩm (Phụ lục 3)"
                  tooltip="Ví dụ: Văn bản / Tài liệu, Báo cáo tổng hợp, Quyết định, Kế hoạch, Phần mềm ứng dụng, Thông báo..."
                >
                  <AutoComplete
                    allowClear
                    showAction={['focus', 'click']}
                    defaultActiveFirstOption={false}
                    options={options}
                    className="w-full"
                    filterOption={(inputValue, option) =>
                      !inputValue || (option?.value ?? '').toLowerCase().includes(inputValue.toLowerCase())
                    }
                  >
                    <Input
                      placeholder="Chọn gợi ý từ danh sách hoặc tự do nhập kết quả..."
                      suffix={<DownOutlined className="text-gray-400 text-xs pointer-events-none" />}
                    />
                  </AutoComplete>
                </Form.Item>
              );
            }}
          </Form.Item>

          <Row gutter={[12, 12]}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="assignedDepartments"
                label={
                  <div className="flex items-center justify-between w-full">
                    <span>Đơn vị chủ trì thực hiện <span className="text-red-500">*</span></span>
                    <Button
                      type="link"
                      size="small"
                      className="p-0 h-auto text-xs text-blue-600 hover:text-blue-500 font-medium"
                      onClick={() => {
                        const current = itemForm.getFieldValue('assignedDepartments') || [];
                        if (current.length === allDepartmentIds.length) {
                          itemForm.setFieldsValue({ assignedDepartments: [] });
                        } else {
                          itemForm.setFieldsValue({ assignedDepartments: allDepartmentIds });
                        }
                      }}
                    >
                      {itemForm.getFieldValue('assignedDepartments')?.length === allDepartmentIds.length
                        ? 'Bỏ chọn tất cả'
                        : 'Chọn tất cả'}
                    </Button>
                  </div>
                }
                rules={[{ required: true, message: 'Chọn ít nhất một đơn vị chủ trì' }]}
              >
                <Select
                  mode="multiple"
                  showSearch
                  placeholder="Chọn Khoa/Phòng/Trung tâm"
                  allowClear
                  options={departmentSelectOptions}
                  filterOption={safeFilterOption}
                  dropdownRender={(menu) => (
                    <div>
                      <div className="p-2 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                        <span className="text-xs text-slate-500 font-medium">
                          Tổng số {departments.length} đơn vị
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="small"
                            type="primary"
                            ghost
                            className="text-xs h-6 px-2"
                            onClick={() => {
                              itemForm.setFieldsValue({ assignedDepartments: allDepartmentIds });
                            }}
                          >
                            Chọn tất cả
                          </Button>
                          <Button
                            size="small"
                            className="text-xs h-6 px-2 text-slate-500"
                            onClick={() => {
                              itemForm.setFieldsValue({ assignedDepartments: [] });
                            }}
                          >
                            Bỏ chọn
                          </Button>
                        </div>
                      </div>
                      {menu}
                    </div>
                  )}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="coordinatingDepartments"
                label={
                  <div className="flex items-center justify-between w-full">
                    <span>Đơn vị phối hợp</span>
                    <Button
                      type="link"
                      size="small"
                      className="p-0 h-auto text-xs text-blue-600 hover:text-blue-500 font-medium"
                      onClick={() => {
                        const current = itemForm.getFieldValue('coordinatingDepartments') || [];
                        if (current.length === allDepartmentIds.length) {
                          itemForm.setFieldsValue({ coordinatingDepartments: [] });
                        } else {
                          itemForm.setFieldsValue({ coordinatingDepartments: allDepartmentIds });
                        }
                      }}
                    >
                      {itemForm.getFieldValue('coordinatingDepartments')?.length === allDepartmentIds.length
                        ? 'Bỏ chọn tất cả'
                        : 'Chọn tất cả'}
                    </Button>
                  </div>
                }
              >
                <Select
                  mode="multiple"
                  showSearch
                  placeholder="Đơn vị phối hợp (nếu có)"
                  allowClear
                  options={departmentSelectOptions}
                  filterOption={safeFilterOption}
                  dropdownRender={(menu) => (
                    <div>
                      <div className="p-2 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                        <span className="text-xs text-slate-500 font-medium">
                          Tổng số {departments.length} đơn vị
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="small"
                            type="primary"
                            ghost
                            className="text-xs h-6 px-2"
                            onClick={() => {
                              itemForm.setFieldsValue({ coordinatingDepartments: allDepartmentIds });
                            }}
                          >
                            Chọn tất cả
                          </Button>
                          <Button
                            size="small"
                            className="text-xs h-6 px-2 text-slate-500"
                            onClick={() => {
                              itemForm.setFieldsValue({ coordinatingDepartments: [] });
                            }}
                          >
                            Bỏ chọn
                          </Button>
                        </div>
                      </div>
                      {menu}
                    </div>
                  )}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="bghInCharge"
            label="Ban Giám hiệu phụ trách chỉ đạo"
            rules={[{ required: true, message: 'Chọn lãnh đạo Ban Giám hiệu phụ trách' }]}
          >
            <Select
              mode="multiple"
              showSearch
              placeholder="Chọn lãnh đạo Ban Giám hiệu"
              allowClear
              options={bghSelectOptions}
              filterOption={safeFilterOption}
            />
          </Form.Item>

          <Row gutter={[12, 12]}>
            <Col xs={24} sm={14}>
              <Form.Item
                name="expectedRange"
                label="Hạn dự kiến HT (Từ ngày - Đến ngày)"
                rules={[{ required: true, message: 'Chọn khoảng thời gian dự kiến hoàn thành' }]}
              >
                <DatePicker.RangePicker format="DD/MM/YYYY" className="w-full" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item name="actualCompletedDate" label="Ngày thực tế HT (nếu có)">
                <DatePicker format="DD/MM/YYYY" className="w-full" allowClear />
              </Form.Item>
            </Col>
          </Row>

          {/* Trạng thái thực hiện nhiệm vụ (dạng nút nổi bật) */}
          <Form.Item
            name="status"
            label="Trạng thái nhiệm vụ"
            initialValue="IN_PROGRESS"
          >
            <Form.Item noStyle shouldUpdate>
              {({ getFieldValue, setFieldsValue }) => {
                const currentStatus = getFieldValue('status') || 'IN_PROGRESS';
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {STATUS_OPTIONS.map((opt) => {
                      const isSelected = currentStatus === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            const newVals = { status: opt.value };
                            if (opt.value === 'COMPLETED') {
                              if (!getFieldValue('actualCompletedDate')) {
                                newVals.actualCompletedDate = dayjs();
                              }
                            } else {
                              newVals.actualCompletedDate = null;
                            }
                            setFieldsValue(newVals);
                          }}
                          className={`p-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm scale-[1.02]'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400 hover:bg-slate-50'
                          }`}
                        >
                          <Tag
                            color={opt.color}
                            className={`mr-0 font-bold ${isSelected ? '!text-white !bg-transparent !border-0' : ''}`}
                          >
                            {opt.label}
                          </Tag>
                        </button>
                      );
                    })}
                  </div>
                );
              }}
            </Form.Item>
          </Form.Item>

          {/* Lý do tạm dừng khi status là PAUSED */}
          <Form.Item noStyle shouldUpdate={(prevValues, currentValues) => prevValues.status !== currentValues.status}>
            {({ getFieldValue }) =>
              getFieldValue('status') === 'PAUSED' ? (
                <Form.Item
                  name="pauseReason"
                  label="Lý do tạm ngưng thực hiện"
                  rules={[{ required: true, message: 'Vui lòng nhập lý do tạm ngưng nhiệm vụ' }]}
                  className="mt-2"
                >
                  <TextArea rows={2} placeholder="Nhập lý do hoặc nguyên nhân tạm ngưng nhiệm vụ..." />
                </Form.Item>
              ) : null
            }
          </Form.Item>

          {/* Tệp đính kèm */}
          <Form.Item label="Tệp đính kèm (văn bản, tài liệu, minh chứng nếu có)">
            <Upload
              customRequest={handleCustomUpload}
              showUploadList={false}
              disabled={isUploading}
            >
              <Button icon={<UploadOutlined />} loading={isUploading} size="middle">
                Tải lên tệp đính kèm
              </Button>
            </Upload>

            {uploadedFiles.length > 0 && (
              <div className="mt-2 space-y-1.5">
                {uploadedFiles.map((file) => (
                  <div
                    key={file.fileId}
                    className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <PaperClipOutlined className="text-blue-500 shrink-0" />
                      <span className="truncate font-medium text-slate-700">{file.fileName}</span>
                    </div>
                    <Button
                      type="text"
                      danger
                      size="small"
                      icon={<DeleteOutlined />}
                      onClick={() => handleRemoveUploadedFile(file.fileId)}
                    />
                  </div>
                ))}
              </div>
            )}
          </Form.Item>

          <Form.Item name="manualRemark" label="Ghi chú thêm">
            <Input placeholder="Ghi chú thêm của Quản lý / Ban Giám hiệu..." />
          </Form.Item>

          {!editingItem && (
            <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl text-xs space-y-1">
              <div className="font-semibold text-blue-900 flex items-center gap-1.5">
                <ScheduleOutlined className="text-blue-600" />
                <span>Tự động phân công công việc trên hệ thống:</span>
              </div>
              <div className="text-slate-600 text-[11px] leading-relaxed">
                Hệ thống sẽ <strong>tự động tạo một công việc mới</strong> trong phân hệ Công việc &amp; Lịch công tác. Người thực hiện chính mặc định là <strong>Cấp trưởng đơn vị chủ trì</strong>; Người phối hợp là <strong>Cấp trưởng đơn vị phối hợp</strong> và <strong>Ban Giám hiệu chỉ đạo</strong>, đồng thời tự động gửi email và thông báo chuông.
              </div>
            </div>
          )}
        </Form>
      </Modal>

      {/* MODAL 3: Cập nhật tiến độ & hoàn thành thực tế (Chỉ Manager) */}
      <Modal
        title={<span className="font-bold text-base text-blue-900">Cập Nhật Tiến Độ & Ngày Hoàn Thành</span>}
        open={progressModalVisible}
        onCancel={() => setProgressModalVisible(false)}
        onOk={() => progressForm.submit()}
        okText="Lưu Cập Nhật"
        cancelText="Hủy"
        width="95%"
        style={{ maxWidth: 520 }}
        centered
      >
        <Form form={progressForm} layout="vertical" onFinish={handleUpdateProgress} className="pt-2">
          {progressItem && (
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 mb-3 text-xs space-y-1">
              <div className="font-bold text-slate-800">{progressItem.taskContent}</div>
              <div className="text-slate-500">
                Hạn dự kiến HT:{' '}
                <span className="font-semibold text-blue-700">
                  {progressItem.startDate && progressItem.expectedDeadline
                    ? `${dayjs(progressItem.startDate).format('DD/MM/YYYY')} - ${dayjs(progressItem.expectedDeadline).format('DD/MM/YYYY')}`
                    : (progressItem.expectedDeadline ? dayjs(progressItem.expectedDeadline).format('DD/MM/YYYY') : '—')}
                </span>
              </div>
            </div>
          )}

          <Form.Item name="actualCompletedDate" label="Ngày thực tế hoàn thành">
            <DatePicker format="DD/MM/YYYY" className="w-full" allowClear placeholder="Chọn ngày nếu đã hoàn thành" />
          </Form.Item>

          <Form.Item name="progressPercent" label="Tiến độ thực hiện (%)">
            <InputNumber min={0} max={100} className="w-full" />
          </Form.Item>

          {/* Trạng thái dạng nổi bật lựa chọn nút */}
          <Form.Item
            name="status"
            label="Trạng thái thực hiện"
            rules={[{ required: true, message: 'Vui lòng chọn trạng thái' }]}
          >
            <Form.Item noStyle shouldUpdate>
              {({ getFieldValue, setFieldsValue }) => {
                const currentStatus = getFieldValue('status') || 'IN_PROGRESS';
                return (
                  <div className="grid grid-cols-2 gap-2">
                    {STATUS_OPTIONS.map((opt) => {
                      const isSelected = currentStatus === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            const newVals = { status: opt.value };
                            if (opt.value === 'COMPLETED') {
                              if (!getFieldValue('actualCompletedDate')) {
                                newVals.actualCompletedDate = dayjs();
                              }
                              newVals.progressPercent = 100;
                            } else {
                              newVals.actualCompletedDate = null;
                            }
                            setFieldsValue(newVals);
                          }}
                          className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-blue-600 text-white border-blue-600 shadow-sm scale-[1.02]'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400 hover:bg-slate-50'
                          }`}
                        >
                          <Tag
                            color={opt.color}
                            className={`mr-0 font-bold ${isSelected ? '!text-white !bg-transparent !border-0' : ''}`}
                          >
                            {opt.label}
                          </Tag>
                        </button>
                      );
                    })}
                  </div>
                );
              }}
            </Form.Item>
          </Form.Item>

          {/* Lý do tạm dừng nếu chọn PAUSED */}
          <Form.Item noStyle shouldUpdate={(prevValues, currentValues) => prevValues.status !== currentValues.status}>
            {({ getFieldValue }) =>
              getFieldValue('status') === 'PAUSED' ? (
                <Form.Item
                  name="pauseReason"
                  label="Lý do tạm ngưng thực hiện"
                  rules={[{ required: true, message: 'Vui lòng nhập lý do tạm ngưng nhiệm vụ' }]}
                  className="mt-2"
                >
                  <TextArea rows={2} placeholder="Nhập nguyên nhân hoặc lý do tạm ngưng..." />
                </Form.Item>
              ) : null
            }
          </Form.Item>
        </Form>
      </Modal>

      {/* MODAL 4: Import danh sách nhiệm vụ từ Excel */}
      <Modal
        title={<span className="font-bold text-base text-blue-900">Import Danh Sách Nhiệm Vụ Từ Excel</span>}
        open={importModalVisible}
        onCancel={() => {
          setImportModalVisible(false);
          setImportedPreviewList([]);
        }}
        onOk={handleConfirmImport}
        okText={importLoading ? 'Đang Import...' : `Xác Nhận Import (${importedPreviewList.length} nhiệm vụ)`}
        okButtonProps={{ disabled: importedPreviewList.length === 0, loading: importLoading }}
        cancelText="Hủy"
        width="95%"
        style={{ maxWidth: 850 }}
        centered
      >
        <div className="space-y-4 pt-2">
          {/* Hướng dẫn và Nút tải file mẫu */}
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-blue-900 text-sm">Hướng dẫn Import:</span>
              <Button
                size="small"
                type="primary"
                ghost
                icon={<DownloadOutlined />}
                onClick={handleDownloadSampleExcel}
                className="text-xs"
              >
                Tải file mẫu Excel (.xlsx)
              </Button>
            </div>
            <ul className="list-disc list-inside text-slate-600 space-y-1">
              <li>File Excel mẫu có kèm các <strong>Sheet phụ tra cứu</strong> (Danh mục Đơn vị, Ban Giám hiệu, Nhóm nhiệm vụ) giúp bạn sao chép chuẩn xác không bị lỗi.</li>
              <li>Hệ thống sẽ tự động ghép nối Tên đơn vị và Tên Ban Giám hiệu theo dữ liệu thực tế của trường.</li>
            </ul>
          </div>

          {/* Vùng tải file có viền rõ ràng */}
          <div className="border-2 border-dashed border-blue-300 rounded-2xl p-4 bg-slate-50 hover:bg-blue-50/50 hover:border-blue-500 transition-all text-center">
            <Upload
              accept=".xlsx, .xls"
              beforeUpload={handleReadExcelFile}
              showUploadList={false}
              className="w-full block"
            >
              <div className="py-4 cursor-pointer flex flex-col items-center justify-center space-y-2">
                <div className="p-3 bg-blue-100 text-blue-600 rounded-full inline-flex">
                  <InboxOutlined className="text-3xl" />
                </div>
                <div className="font-semibold text-slate-800 text-sm">
                  Nhấp hoặc kéo thả tệp Excel vào đây để tải lên
                </div>
                <div className="text-xs text-slate-500">
                  Hỗ trợ định dạng .xlsx hoặc .xls
                </div>
              </div>
            </Upload>
          </div>

          {/* Danh sách nhiệm vụ đã đọc được để xem trước */}
          {importedPreviewList.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-700">
                  Xem trước dữ liệu ({importedPreviewList.length} nhiệm vụ tìm thấy):
                </span>
                <Button
                  size="small"
                  danger
                  type="text"
                  onClick={() => setImportedPreviewList([])}
                >
                  Xóa danh sách tải lên
                </Button>
              </div>

              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                {importedPreviewList.map((item, idx) => (
                  <div key={idx} className="p-2.5 flex items-start justify-between gap-3 hover:bg-slate-50">
                    <div className="space-y-0.5">
                      <div className="font-bold text-blue-800 text-[11px]">{item.groupName}</div>
                      <div className="font-medium text-slate-800">{item.taskContent}</div>
                      {item.outputResult && (
                        <div className="text-[11px] text-emerald-700">
                          Sản phẩm (PL3): <span className="font-semibold">{item.outputResult}</span>
                        </div>
                      )}
                      <div className="text-slate-500 text-[11px]">
                        Chủ trì: <span className="text-cyan-700">{item.assignedDepartmentNames?.join(', ') || 'Chưa rõ'}</span> • BGH: <span className="text-purple-700">{item.bghNames?.join(', ') || 'Ban Giám hiệu'}</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-[11px] text-slate-500">
                      Hạn: {item.expectedDeadline ? dayjs(item.expectedDeadline).format('DD/MM/YYYY') : '—'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* MODAL 5: Xem chi tiết nhiệm vụ (Dành cho Manager, Cấp trưởng, Cấp phó) */}
      <Modal
        title={<span className="font-bold text-base text-blue-900">Chi Tiết Nhiệm Vụ Kế Hoạch Quý</span>}
        open={detailModalVisible}
        onCancel={() => setDetailModalVisible(false)}
        footer={[
          (isLeader || isManager) && (
            <Button
              key="submit-report"
              type="primary"
              icon={<SendOutlined />}
              onClick={() => {
                setDetailModalVisible(false);
                navigate('/online-records/submit');
              }}
              className="bg-blue-600"
            >
              Gửi Hồ Sơ Báo Cáo
            </Button>
          ),
          <Button key="close" onClick={() => setDetailModalVisible(false)}>
            Đóng
          </Button>,
        ]}
        width="95%"
        style={{ maxWidth: 680 }}
        centered
      >
        {detailItem && (
          <div className="space-y-4 pt-2 text-xs min-w-0">
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl space-y-1">
              <span className="text-[11px] font-bold text-blue-800 uppercase tracking-wide block break-words">
                {detailItem.groupName}
              </span>
              <div className="text-sm font-bold text-slate-800 leading-snug break-words">
                {detailItem.taskContent}
              </div>
            </div>

            <Row gutter={[16, 16]}>
              <Col span={24}>
                <span className="text-slate-400 font-medium block">Trình tự thực hiện:</span>
                <span className="font-semibold text-slate-800 text-sm whitespace-pre-line break-words block">
                  {detailItem.expectedOutcome || '—'}
                </span>
              </Col>

              <Col span={24}>
                <span className="text-slate-400 font-medium block">Kết quả đầu ra / Sản phẩm (Phụ lục 3):</span>
                <div className="mt-1">
                  {detailItem.outputResult ? (
                    <Tag color="green" className="font-semibold text-xs py-1 px-2.5 mr-0 whitespace-normal break-words max-w-full h-auto leading-snug">
                      {detailItem.outputResult}
                    </Tag>
                  ) : (
                    <span className="text-slate-400 italic">Chưa xác định</span>
                  )}
                </div>
              </Col>

              <Col xs={24} sm={12}>
                <span className="text-slate-400 font-medium block">Đơn vị chủ trì thực hiện:</span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {detailItem.assignedDepartments && detailItem.assignedDepartments.length > 0 ? (
                    detailItem.assignedDepartments.map((d) => (
                      <Tag color="cyan" key={d._id} className="font-semibold text-xs mr-0 whitespace-normal break-words max-w-full h-auto py-0.5 leading-snug">
                        {d.departmentName}
                      </Tag>
                    ))
                  ) : (
                    <span className="text-slate-400 italic">Chưa phân công</span>
                  )}
                </div>
              </Col>

              <Col xs={24} sm={12}>
                <span className="text-slate-400 font-medium block">Đơn vị phối hợp:</span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {detailItem.coordinatingDepartments && detailItem.coordinatingDepartments.length > 0 ? (
                    detailItem.coordinatingDepartments.map((d) => (
                      <Tag key={d._id} className="text-slate-600 text-xs mr-0 whitespace-normal break-words max-w-full h-auto py-0.5 leading-snug">
                        {d.departmentName}
                      </Tag>
                    ))
                  ) : (
                    <span className="text-slate-400 italic">Không có</span>
                  )}
                </div>
              </Col>

              <Col xs={24} sm={12}>
                <span className="text-slate-400 font-medium block">Ban Giám hiệu phụ trách chỉ đạo:</span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {detailItem.bghInCharge && detailItem.bghInCharge.length > 0 ? (
                    detailItem.bghInCharge.map((u) => (
                      <Tag color="purple" key={u._id} className="font-semibold text-xs mr-0 whitespace-normal break-words max-w-full h-auto py-0.5 leading-snug">
                        {u.name}{u.position?.positionName ? `: ${u.position.positionName}` : ''}
                      </Tag>
                    ))
                  ) : (
                    <span className="text-slate-400 italic">Ban Giám hiệu</span>
                  )}
                </div>
              </Col>

              <Col xs={24} sm={12}>
                <span className="text-slate-400 font-medium block">Hạn dự kiến hoàn thành:</span>
                <span className="font-bold text-blue-700 text-xs">
                  {detailItem.startDate && detailItem.expectedDeadline
                    ? `${dayjs(detailItem.startDate).format('DD/MM/YYYY')} - ${dayjs(detailItem.expectedDeadline).format('DD/MM/YYYY')}`
                    : (detailItem.expectedDeadline ? dayjs(detailItem.expectedDeadline).format('DD/MM/YYYY') : '—')}
                </span>
              </Col>

              <Col xs={24} sm={12}>
                <span className="text-slate-400 font-medium block">Thời gian thực tế hoàn thành:</span>
                <span className="font-bold text-emerald-700 text-xs">
                  {detailItem.actualCompletedDate
                    ? dayjs(detailItem.actualCompletedDate).format('DD/MM/YYYY')
                    : 'Chưa hoàn thành'}
                </span>
              </Col>

              <Col xs={24} sm={12}>
                <span className="text-slate-400 font-medium block">Đánh giá / Nhận xét tự động:</span>
                <span className="font-semibold text-slate-700 text-xs">
                  {detailItem.autoRemark || '—'}
                </span>
              </Col>

              <Col xs={24} sm={12}>
                <span className="text-slate-400 font-medium block">Trạng thái công việc:</span>
                <div className="mt-1">
                  {(() => {
                    const opt = STATUS_OPTIONS.find((s) => s.value === detailItem.status) || STATUS_OPTIONS[0];
                    return (
                      <Tag color={opt.color} className="font-bold text-xs mr-0 whitespace-normal break-words max-w-full h-auto py-0.5 leading-snug">
                        {opt.label}
                      </Tag>
                    );
                  })()}
                </div>
              </Col>

              {detailItem.status === 'PAUSED' && detailItem.pauseReason && (
                <Col span={24}>
                  <span className="text-amber-600 font-medium block">Lý do tạm ngưng:</span>
                  <div className="p-2 bg-amber-50 rounded-lg text-amber-900 text-xs mt-1 border border-amber-200 break-words">
                    {detailItem.pauseReason}
                  </div>
                </Col>
              )}

              {detailItem.files && detailItem.files.length > 0 && (
                <Col span={24}>
                  <span className="text-slate-400 font-medium block">Tệp đính kèm:</span>
                  <div className="mt-1">{renderFileList(detailItem.files)}</div>
                </Col>
              )}

              {detailItem.manualRemark && (
                <Col span={24}>
                  <span className="text-slate-400 font-medium block">Ghi chú thêm:</span>
                  <div className="p-2 bg-slate-50 rounded-lg text-slate-700 text-xs mt-1 border border-slate-200 break-words whitespace-pre-line">
                    {detailItem.manualRemark}
                  </div>
                </Col>
              )}

              {detailItem.createdTaskId && (
                <Col span={24}>
                  <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-indigo-700 uppercase tracking-wide flex items-center gap-1.5">
                        <ScheduleOutlined className="shrink-0" />
                        <span>Công việc đã tự động phân công trên hệ thống</span>
                      </div>
                      <div className="text-xs text-slate-700 font-medium mt-0.5 break-words">
                        {typeof detailItem.createdTaskId === 'object' && detailItem.createdTaskId.title
                          ? detailItem.createdTaskId.title
                          : detailItem.taskContent}
                      </div>
                    </div>
                    <Button
                      type="primary"
                      size="small"
                      icon={<LinkOutlined />}
                      className="bg-indigo-600 hover:bg-indigo-500 text-xs shrink-0 self-start sm:self-center"
                      onClick={() => {
                        const taskId = detailItem.createdTaskId._id || detailItem.createdTaskId;
                        window.open(`/schedule?taskId=${taskId}`, '_blank');
                      }}
                    >
                      Mở Công Việc
                    </Button>
                  </div>
                </Col>
              )}

              {/* Lịch sử ghi nhận và các mốc thời gian cập nhật trạng thái */}
              <Col span={24}>
                <div className="p-3 bg-purple-50/70 rounded-xl border border-purple-200">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                    <span className="font-bold text-xs flex items-center gap-1.5 text-purple-900">
                      <HistoryOutlined className="text-purple-600 shrink-0" />
                      Lịch sử ghi nhận & cập nhật trạng thái ({detailItem.history?.length || 0}):
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Khởi tạo: {detailItem.createdAt ? dayjs(detailItem.createdAt).format('DD/MM/YYYY HH:mm') : '—'}
                    </span>
                  </div>

                  {(!detailItem.history || detailItem.history.length === 0) ? (
                    <div className="p-3 bg-white rounded-lg text-slate-400 italic text-center border border-slate-100">
                      Chưa ghi nhận lịch sử thay đổi bổ sung. Thời gian hoàn thành thực tế được ghi nhận:{" "}
                      <strong className="text-emerald-700">
                        {detailItem.actualCompletedDate ? dayjs(detailItem.actualCompletedDate).format('DD/MM/YYYY') : 'Chưa hoàn thành'}
                      </strong>
                    </div>
                  ) : (
                    <div className="bg-white p-3 rounded-lg border border-slate-100 max-h-56 overflow-y-auto">
                      <Timeline
                        className="text-xs"
                        items={detailItem.history.map((h, idx) => {
                          let dotColor = 'blue';
                          if (h.action === 'CREATE') dotColor = 'green';
                          else if (h.action === 'STATUS_CHANGE') dotColor = 'orange';

                          const actorDisplay = h.actor?.name || h.actorName || 'Người dùng hệ thống';
                          return {
                            color: dotColor,
                            children: (
                              <div key={idx} className="space-y-0.5">
                                <div className="font-semibold text-slate-800 leading-snug">
                                  {h.details || 'Cập nhật thông tin nhiệm vụ'}
                                </div>
                                <div className="text-slate-400 text-[11px] flex items-center gap-1.5">
                                  <span className="font-medium text-slate-600">{actorDisplay}</span>
                                  <span>•</span>
                                  <span className="text-indigo-600 font-medium">{dayjs(h.timestamp).format('DD/MM/YYYY HH:mm:ss')}</span>
                                </div>
                              </div>
                            ),
                          };
                        })}
                      />
                    </div>
                  )}
                </div>
              </Col>
            </Row>
          </div>
        )}
      </Modal>

      {/* MODAL 6: Xem lịch sử thay đổi nội dung & trạng thái nhiệm vụ */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-blue-900">
            <HistoryOutlined className="text-purple-600 text-lg" />
            <span className="font-bold text-base">Lịch Sử Thay Đổi Nhiệm Vụ</span>
          </div>
        }
        open={historyModalVisible}
        onCancel={() => {
          setHistoryModalVisible(false);
          setHistoryItem(null);
        }}
        footer={[
          <Button key="close" onClick={() => {
            setHistoryModalVisible(false);
            setHistoryItem(null);
          }}>
            Đóng
          </Button>,
        ]}
        width="95%"
        style={{ maxWidth: 650 }}
        centered
      >
        {historyItem && (
          <div className="space-y-4 pt-2 text-xs">
            {/* Tóm tắt nhiệm vụ */}
            <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl space-y-1">
              <span className="text-[11px] font-bold text-purple-800 uppercase tracking-wide block break-words">
                {historyItem.groupName}
              </span>
              <div className="text-sm font-bold text-slate-800 leading-snug break-words">
                {historyItem.taskContent}
              </div>
              <div className="text-[11px] text-slate-500 pt-1 flex flex-wrap items-center gap-2">
                <span>Trạng thái hiện tại:</span>
                {(() => {
                  const opt = STATUS_OPTIONS.find((s) => s.value === historyItem.status) || STATUS_OPTIONS[0];
                  return <Tag color={opt.color} className="font-semibold mr-0 whitespace-normal break-words max-w-full h-auto py-0.5 leading-snug">{opt.label}</Tag>;
                })()}
                {historyItem.pauseReason && (
                  <span className="text-amber-700 italic break-words">({historyItem.pauseReason})</span>
                )}
              </div>
            </div>

            {/* Dòng thời gian lịch sử */}
            <div className="p-3 bg-white rounded-xl border border-slate-200">
              <span className="font-bold text-slate-800 text-xs block mb-3">
                Nhật ký tiến trình & các lần chỉnh sửa ({historyItem.history?.length || 0}):
              </span>
              {(!historyItem.history || historyItem.history.length === 0) ? (
                <div className="text-center py-6 text-slate-400 italic">
                  Chưa ghi nhận lịch sử thay đổi nào cho nhiệm vụ này.
                </div>
              ) : (
                <Timeline
                  className="mt-2 text-xs"
                  items={historyItem.history.map((h, idx) => {
                    let dotColor = 'blue';
                    if (h.action === 'CREATE') dotColor = 'green';
                    else if (h.action === 'STATUS_CHANGE') dotColor = 'orange';

                    const actorDisplay = h.actor?.name || h.actorName || 'Người dùng hệ thống';
                    return {
                      color: dotColor,
                      children: (
                        <div key={idx} className="space-y-1">
                          <div className="font-semibold text-slate-800 leading-snug">
                            {h.details || 'Cập nhật thông tin nhiệm vụ'}
                          </div>
                          <div className="text-slate-400 text-[11px] flex items-center gap-1.5">
                            <span className="font-medium text-slate-600">{actorDisplay}</span>
                            <span>•</span>
                            <span>{dayjs(h.timestamp).format('DD/MM/YYYY HH:mm:ss')}</span>
                          </div>
                        </div>
                      ),
                    };
                  })}
                />
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 7: Thống kê tiến độ theo Đơn vị (Phòng / Khoa / Trung tâm) */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-purple-900">
            <BarChartOutlined className="text-purple-600 text-lg" />
            <span className="font-bold text-base">Thống Kê Tiến Độ Nhiệm Vụ Theo Đơn Vị</span>
          </div>
        }
        open={deptStatsModalVisible}
        onCancel={() => setDeptStatsModalVisible(false)}
        footer={[
          <Button key="close" onClick={() => setDeptStatsModalVisible(false)}>
            Đóng
          </Button>,
        ]}
        width="95%"
        style={{ maxWidth: 960 }}
        centered
      >
        <div className="space-y-4 pt-2">
          {/* Thanh tóm tắt nhanh */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 bg-purple-50 rounded-xl border border-purple-200">
              <span className="text-[11px] font-semibold text-purple-700 uppercase block">Đơn vị tham gia</span>
              <span className="text-xl font-bold text-purple-900">{departmentStats.length}</span>
            </div>
            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
              <span className="text-[11px] font-semibold text-emerald-700 uppercase block">Tổng việc đúng hạn</span>
              <span className="text-xl font-bold text-emerald-800">
                {departmentStats.reduce((sum, d) => sum + d.onTimeCount, 0)}
              </span>
            </div>
            <div className="p-3 bg-blue-50 rounded-xl border border-blue-200">
              <span className="text-[11px] font-semibold text-blue-700 uppercase block">Tổng việc đang làm</span>
              <span className="text-xl font-bold text-blue-800">
                {departmentStats.reduce((sum, d) => sum + d.inProgressCount, 0)}
              </span>
            </div>
            <div className="p-3 bg-red-50 rounded-xl border border-red-200">
              <span className="text-[11px] font-semibold text-red-700 uppercase block">Tổng việc trễ / quá hạn</span>
              <span className="text-xl font-bold text-red-800">
                {departmentStats.reduce((sum, d) => sum + d.overdueCount, 0)}
              </span>
            </div>
          </div>

          {/* Bộ lọc trong modal thống kê */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-semibold text-slate-600">Xem nhanh:</span>
              <Button
                size="small"
                type={deptStatsFilter === 'ALL' ? 'primary' : 'default'}
                onClick={() => setDeptStatsFilter('ALL')}
                className="text-xs rounded-lg"
              >
                Tất cả ({departmentStats.length})
              </Button>
              <Button
                size="small"
                danger={deptStatsFilter === 'OVERDUE'}
                type={deptStatsFilter === 'OVERDUE' ? 'primary' : 'default'}
                onClick={() => setDeptStatsFilter('OVERDUE')}
                className="text-xs rounded-lg"
              >
                Có việc trễ / quá hạn ({departmentStats.filter(d => d.overdueCount > 0).length})
              </Button>
              <Button
                size="small"
                type={deptStatsFilter === 'ON_TIME' ? 'primary' : 'default'}
                style={deptStatsFilter === 'ON_TIME' ? { backgroundColor: '#10b981', borderColor: '#10b981' } : {}}
                onClick={() => setDeptStatsFilter('ON_TIME')}
                className="text-xs rounded-lg"
              >
                Có việc đúng hạn ({departmentStats.filter(d => d.onTimeCount > 0).length})
              </Button>
            </div>

            <Input
              placeholder="Tìm tên đơn vị..."
              allowClear
              prefix={<SearchOutlined className="text-slate-400" />}
              value={deptStatsKeyword}
              onChange={(e) => setDeptStatsKeyword(e.target.value)}
              className="w-full sm:w-60 text-xs rounded-lg"
              size="small"
            />
          </div>

          {/* Bảng danh sách đơn vị */}
          <Table
            dataSource={filteredDeptStats}
            rowKey="departmentId"
            pagination={{ pageSize: 8, showSizeChanger: false }}
            size="small"
            bordered
            scroll={{ x: 640 }}
            className="rounded-lg overflow-hidden text-xs"
            columns={[
              {
                title: 'STT',
                width: 50,
                align: 'center',
                render: (_, __, idx) => idx + 1,
              },
              {
                title: 'Tên Đơn Vị (Phòng / Khoa / TT)',
                dataIndex: 'departmentName',
                key: 'departmentName',
                render: (name, rec) => (
                  <div>
                    <span className="font-semibold text-slate-800 text-xs">{name}</span>
                    {rec.departmentCode && (
                      <span className="text-[10px] text-slate-400 block">{rec.departmentCode}</span>
                    )}
                  </div>
                ),
              },
              {
                title: 'Tổng việc',
                dataIndex: 'totalTasks',
                key: 'totalTasks',
                width: 80,
                align: 'center',
                sorter: (a, b) => a.totalTasks - b.totalTasks,
                render: (val) => <Tag className="font-bold text-slate-700">{val}</Tag>,
              },
              {
                title: 'Đúng / Trước hạn',
                dataIndex: 'onTimeCount',
                key: 'onTimeCount',
                width: 110,
                align: 'center',
                sorter: (a, b) => a.onTimeCount - b.onTimeCount,
                render: (val) => (
                  <Tag color="success" className="font-bold">
                    {val} việc
                  </Tag>
                ),
              },
              {
                title: 'Đang làm',
                dataIndex: 'inProgressCount',
                key: 'inProgressCount',
                width: 90,
                align: 'center',
                sorter: (a, b) => a.inProgressCount - b.inProgressCount,
                render: (val) => (
                  <Tag color="processing" className="font-bold">
                    {val}
                  </Tag>
                ),
              },
              {
                title: 'Trễ / Quá hạn',
                dataIndex: 'overdueCount',
                key: 'overdueCount',
                width: 105,
                align: 'center',
                sorter: (a, b) => a.overdueCount - b.overdueCount,
                render: (val) => (
                  <Tag color={val > 0 ? 'error' : 'default'} className="font-bold">
                    {val} việc
                  </Tag>
                ),
              },
              {
                title: 'Tỷ lệ đúng hạn',
                dataIndex: 'onTimeRate',
                key: 'onTimeRate',
                width: 140,
                sorter: (a, b) => a.onTimeRate - b.onTimeRate,
                render: (val) => (
                  <div className="flex items-center gap-2">
                    <Progress
                      percent={val}
                      size="small"
                      status={val === 100 ? 'success' : val < 50 ? 'exception' : 'active'}
                      strokeColor={val >= 80 ? '#10b981' : val >= 50 ? '#3b82f6' : '#ef4444'}
                    />
                  </div>
                ),
              },
              {
                title: 'Thao tác lọc',
                key: 'action',
                width: 120,
                align: 'center',
                render: (_, rec) => (
                  <Space size="small">
                    <Tooltip title="Lọc danh sách các nhiệm vụ của đơn vị này trên bảng chính">
                      <Button
                        size="small"
                        type="link"
                        icon={<EyeOutlined />}
                        className="text-xs text-blue-600 hover:text-blue-700 p-0 font-medium"
                        onClick={() => {
                          setFilterDepartment(rec.departmentId);
                          setDeptStatsModalVisible(false);
                          message.info(`Đang hiển thị danh sách nhiệm vụ của ${rec.departmentName}`);
                        }}
                      >
                        Xem việc
                      </Button>
                    </Tooltip>
                    {rec.overdueCount > 0 && (
                      <Tooltip title="Chỉ xem các việc trễ / quá hạn của đơn vị">
                        <Button
                          size="small"
                          type="link"
                          danger
                          className="text-xs p-0 font-medium"
                          onClick={() => {
                            setFilterDepartment(rec.departmentId);
                            setFilterStatus('LATE_OR_OVERDUE');
                            setDeptStatsModalVisible(false);
                            message.warning(`Đang lọc các việc trễ / quá hạn của ${rec.departmentName}`);
                          }}
                        >
                          Trễ hạn ({rec.overdueCount})
                        </Button>
                      </Tooltip>
                    )}
                  </Space>
                ),
              },
            ]}
          />
        </div>
      </Modal>
    </div>
  );
};

export default QuarterlyPlanPage;
