import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Col,
  Collapse,
  DatePicker,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Select,
  Space,
  Statistic,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  Upload,
  message,
} from "antd";
import {
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EyeOutlined,
  InfoCircleOutlined,
  PlusOutlined,
  RobotOutlined,
  SearchOutlined,
  SyncOutlined,
  TeamOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { getAllDepartments } from "../../api/DepartmentAPI";
import {
  createLeaveRequest,
  deleteLeaveRequest,
  exportLeaveExcel,
  fetchLeaveAttachmentBlob,
  getLeaveRequests,
  getLeaveSummary,
  parseLeaveFormWithAI,
  syncQuotasByLaborLaw,
  updateLeaveRequest,
  upsertLeaveQuota,
} from "../../api/leaveManagementApi";

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

const LEAVE_TYPE_OPTIONS = [
  { value: "ANNUAL_LEAVE", label: "Nghỉ phép năm (Trừ phép)", color: "blue" },
  { value: "PERSONAL_PAID", label: "Việc riêng hưởng lương (Điều 115)", color: "green" },
  { value: "UNPAID", label: "Nghỉ không hưởng lương", color: "default" },
  { value: "SICK_MATERNITY", label: "Nghỉ ốm / Thai sản (BHXH)", color: "purple" },
  { value: "OTHER", label: "Loại nghỉ khác", color: "orange" },
];

const STATUS_OPTIONS = [
  { value: "APPROVED", label: "Đã duyệt / Ghi nhận", color: "success" },
  { value: "PENDING", label: "Chờ duyệt", color: "warning" },
  { value: "CANCELLED", label: "Đã hủy", color: "error" },
];

const LEAVE_TYPE_MAP = Object.fromEntries(LEAVE_TYPE_OPTIONS.map((item) => [item.value, item]));
const STATUS_MAP = Object.fromEntries(STATUS_OPTIONS.map((item) => [item.value, item]));

const normalizeViText = (str) =>
  String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();

const LeaveManagementPage = () => {
  const currentYear = dayjs().year();
  const [year, setYear] = useState(currentYear);
  const [departmentFilter, setDepartmentFilter] = useState(undefined);
  const [searchText, setSearchText] = useState("");
  const [leaveTypeFilter, setLeaveTypeFilter] = useState(undefined);
  const [statusFilter, setStatusFilter] = useState(undefined);
  const [activeTab, setActiveTab] = useState("summary");
  const [viewMode, setViewMode] = useState("grouped");
  const [expandedDeptKeys, setExpandedDeptKeys] = useState([]);

  const [departments, setDepartments] = useState([]);
  const [summaryRows, setSummaryRows] = useState([]);
  const [requestRows, setRequestRows] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [canViewAll, setCanViewAll] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isDeptLeader, setIsDeptLeader] = useState(false);
  const [currentUserId, setCurrentUserId] = useState("");
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [syncingQuotas, setSyncingQuotas] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [lawModalOpen, setLawModalOpen] = useState(false);
  const [quotaModalOpen, setQuotaModalOpen] = useState(false);
  const [editingQuotaUser, setEditingQuotaUser] = useState(null);
  const [savingQuota, setSavingQuota] = useState(false);
  const [quotaForm] = Form.useForm();

  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState(null);
  const [savingRequest, setSavingRequest] = useState(false);
  const [parsingAI, setParsingAI] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [aiResult, setAiResult] = useState(null);
  const [requestForm] = Form.useForm();
  const summaryReqIdRef = useRef(0);
  const requestsReqIdRef = useRef(0);

  const watchedUserId = Form.useWatch("userId", requestForm);
  const watchedLeaveDays = Form.useWatch("leaveDays", requestForm);
  const watchedDeductAnnual = Form.useWatch("deductAnnualLeave", requestForm);
  const watchedStatus = Form.useWatch("status", requestForm);
  const watchedAutoSeniority = Form.useWatch("autoCalculateSeniority", quotaForm);

  const yearOptions = useMemo(() => {
    const years = [];
    for (let y = currentYear - 2; y <= currentYear + 1; y += 1) {
      years.push({ value: y, label: `Năm ${y}` });
    }
    return years;
  }, [currentYear]);

  const loadDepartments = useCallback(async () => {
    try {
      const res = await getAllDepartments();
      const list = Array.isArray(res)
        ? res
        : res?.AllDepartment || res?.data || res?.departments || [];
      setDepartments(list);
    } catch (error) {
      console.error("Failed to fetch departments:", error);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    const reqId = ++summaryReqIdRef.current;
    setLoadingSummary(true);
    try {
      const res = await getLeaveSummary({
        year,
        department: departmentFilter || undefined,
      });
      if (reqId !== summaryReqIdRef.current) return;
      const normalized = (res?.data || []).map((item) => {
        const u = item.user || {};
        const workStart = item.workStartDate ? dayjs(item.workStartDate) : null;
        const seniorityYears =
          workStart && workStart.isValid() && year >= workStart.year()
            ? Math.max(0, dayjs(`${year}-12-31`).diff(workStart, "year"))
            : 0;
        return {
          ...item,
          userId: u._id || item.userId,
          name: u.name || item.name || "",
          email: u.email || item.email || "",
          departmentId: u.departmentId || item.departmentId || null,
          departmentName: u.departmentName || item.departmentName || "Chưa phân bổ",
          position: u.positionName || item.position || "Nhân sự",
          seniorityYears,
          otherLeaveDays: item.usedOtherDays ?? item.otherLeaveDays ?? 0,
        };
      });
      setSummaryRows(normalized);
      setCanManage(Boolean(res?.canManage));
      setCanViewAll(Boolean(res?.canViewAll));
      setIsAdmin(Boolean(res?.isAdmin));
      setIsDeptLeader(Boolean(res?.isDeptLeader));
      if (res?.currentUserId) setCurrentUserId(res.currentUserId);
    } catch (error) {
      if (reqId === summaryReqIdRef.current) {
        message.error(error?.response?.data?.message || "Không thể tải tổng hợp quỹ phép năm");
      }
    } finally {
      if (reqId === summaryReqIdRef.current) {
        setLoadingSummary(false);
      }
    }
  }, [year, departmentFilter]);

  const loadRequests = useCallback(async () => {
    const reqId = ++requestsReqIdRef.current;
    setLoadingRequests(true);
    try {
      const res = await getLeaveRequests({
        year,
        department: departmentFilter || undefined,
        leaveType: leaveTypeFilter || undefined,
        status: statusFilter || undefined,
      });
      if (reqId !== requestsReqIdRef.current) return;
      setRequestRows(res?.data || []);
      if (typeof res?.canManage === "boolean") {
        setCanManage(res.canManage);
      }
      if (typeof res?.isAdmin === "boolean") {
        setIsAdmin(res.isAdmin);
      }
      if (typeof res?.isDeptLeader === "boolean") {
        setIsDeptLeader(res.isDeptLeader);
      }
      if (res?.currentUserId) {
        setCurrentUserId(res.currentUserId);
      }
    } catch (error) {
      if (reqId === requestsReqIdRef.current) {
        message.error(error?.response?.data?.message || "Không thể tải danh sách đơn nghỉ phép");
      }
    } finally {
      if (reqId === requestsReqIdRef.current) {
        setLoadingRequests(false);
      }
    }
  }, [year, departmentFilter, leaveTypeFilter, statusFilter]);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const normalizedSearch = useMemo(() => normalizeViText(searchText), [searchText]);

  const filteredSummaryRows = useMemo(() => {
    if (!normalizedSearch) return summaryRows;
    return summaryRows.filter((item) => {
      const hay = normalizeViText(
        `${item.name} ${item.email} ${item.departmentName} ${item.position}`
      );
      return hay.includes(normalizedSearch);
    });
  }, [summaryRows, normalizedSearch]);

  const filteredRequestRows = useMemo(() => {
    if (!normalizedSearch) return requestRows;
    return requestRows.filter((item) => {
      const hay = normalizeViText(
        `${item.userName} ${item.user?.email || ""} ${item.departmentName} ${item.reason} ${item.handoverNote}`
      );
      return hay.includes(normalizedSearch);
    });
  }, [requestRows, normalizedSearch]);

  const kpiStats = useMemo(() => {
    const totalStaff = filteredSummaryRows.length;
    const totalEntitled = filteredSummaryRows.reduce((sum, item) => sum + Number(item.totalEntitledDays || 0), 0);
    const totalUsed = filteredSummaryRows.reduce((sum, item) => sum + Number(item.usedAnnualDays || 0), 0);
    const totalRemaining = filteredSummaryRows.reduce((sum, item) => sum + Number(item.remainingDays || 0), 0);
    return {
      totalStaff,
      totalEntitled: Number(totalEntitled.toFixed(1)),
      totalUsed: Number(totalUsed.toFixed(1)),
      totalRemaining: Number(totalRemaining.toFixed(1)),
    };
  }, [filteredSummaryRows]);

  const selectedStaffSummary = useMemo(
    () => summaryRows.find((item) => item.userId === watchedUserId) || null,
    [summaryRows, watchedUserId]
  );

  const groupedDepartments = useMemo(() => {
    const groups = new Map();
    filteredSummaryRows.forEach((row) => {
      const deptName = row.departmentName || "Chưa phân bổ";
      if (!groups.has(deptName)) {
        groups.set(deptName, {
          key: deptName,
          departmentName: deptName,
          rows: [],
          totalEntitled: 0,
          totalUsed: 0,
          totalRemaining: 0,
        });
      }
      const g = groups.get(deptName);
      g.rows.push(row);
      g.totalEntitled += Number(row.totalEntitledDays || 0);
      g.totalUsed += Number(row.usedAnnualDays || 0);
      g.totalRemaining += Number(row.remainingDays || 0);
    });

    return Array.from(groups.values())
      .map((g) => ({
        ...g,
        totalEntitled: Number(g.totalEntitled.toFixed(1)),
        totalUsed: Number(g.totalUsed.toFixed(1)),
        totalRemaining: Number(g.totalRemaining.toFixed(1)),
      }))
      .sort((a, b) => {
        if (a.departmentName === "Chưa phân bổ") return 1;
        if (b.departmentName === "Chưa phân bổ") return -1;
        return a.departmentName.localeCompare(b.departmentName, "vi");
      });
  }, [filteredSummaryRows]);

  useEffect(() => {
    if (departmentFilter || normalizedSearch || filteredSummaryRows.length <= 15) {
      setExpandedDeptKeys(groupedDepartments.map((g) => g.key));
    } else {
      setExpandedDeptKeys([]);
    }
  }, [groupedDepartments, departmentFilter, normalizedSearch, filteredSummaryRows.length]);

  const projectedRemaining = useMemo(() => {
    if (!selectedStaffSummary) return null;
    const baseRemaining = Number(selectedStaffSummary.remainingDays || 0);
    const editingUserId = editingRequest?.user?._id || editingRequest?.user;
    const wasOldDeducted =
      editingRequest &&
      editingUserId === watchedUserId &&
      editingRequest.status === "APPROVED" &&
      editingRequest.deductAnnualLeave !== false;
    const restored = wasOldDeducted ? Number(editingRequest.leaveDays || 0) : 0;
    const willDeduct =
      watchedStatus === "APPROVED" && watchedDeductAnnual !== false
        ? Number(watchedLeaveDays || 0)
        : 0;
    return Number((baseRemaining + restored - willDeduct).toFixed(1));
  }, [selectedStaffSummary, editingRequest, watchedUserId, watchedStatus, watchedDeductAnnual, watchedLeaveDays]);

  const handleSyncQuotas = async () => {
    setSyncingQuotas(true);
    try {
      const res = await syncQuotasByLaborLaw(year);
      message.success(res?.message || `Đã đồng bộ quỹ phép năm ${year}`);
      await loadSummary();
    } catch (error) {
      message.error(error?.response?.data?.message || "Đồng bộ quỹ phép thất bại");
    } finally {
      setSyncingQuotas(false);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const blob = await exportLeaveExcel({
        year,
        department: departmentFilter || undefined,
        search: searchText.trim() || undefined,
        leaveType: leaveTypeFilter || undefined,
        status: statusFilter || undefined,
      });
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `Bao_cao_nghi_phep_${year}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      message.success(`Đã xuất báo cáo nghỉ phép năm ${year}`);
    } catch (error) {
      message.error(error?.response?.data?.message || "Xuất Excel thất bại");
    } finally {
      setExporting(false);
    }
  };

  const openQuotaModal = (record) => {
    setEditingQuotaUser(record);
    quotaForm.setFieldsValue({
      workStartDate: record.workStartDate ? dayjs(record.workStartDate) : null,
      autoCalculateSeniority: true,
      baseDays: record.baseDays ?? 12,
      seniorityDays: record.seniorityDays ?? 0,
      carriedOverDays: record.carriedOverDays ?? 0,
      adjustedDays: record.adjustedDays ?? 0,
      note: record.note || "",
    });
    setQuotaModalOpen(true);
  };

  const handleSaveQuota = async () => {
    try {
      const values = await quotaForm.validateFields();
      setSavingQuota(true);
      await upsertLeaveQuota(editingQuotaUser.userId, {
        year,
        workStartDate: values.workStartDate ? values.workStartDate.format("YYYY-MM-DD") : null,
        autoCalculateSeniority: values.autoCalculateSeniority,
        baseDays: values.baseDays,
        seniorityDays: values.seniorityDays,
        carriedOverDays: values.carriedOverDays,
        adjustedDays: values.adjustedDays,
        note: values.note || "",
      });
      message.success(`Đã cập nhật quỹ phép năm ${year} cho ${editingQuotaUser.name}`);
      setQuotaModalOpen(false);
      await loadSummary();
    } catch (error) {
      if (error?.errorFields) return;
      message.error(error?.response?.data?.message || "Không thể lưu quỹ phép");
    } finally {
      setSavingQuota(false);
    }
  };

  const openCreateRequestModal = (prefillUserId = undefined) => {
    setEditingRequest(null);
    setSelectedFile(null);
    setAiResult(null);
    requestForm.resetFields();
    const defaultUserId = prefillUserId || (!canManage && !isDeptLeader ? currentUserId : undefined);
    requestForm.setFieldsValue({
      userId: defaultUserId,
      leaveType: "ANNUAL_LEAVE",
      dateRange: [dayjs(), dayjs()],
      leaveDays: 1,
      deductAnnualLeave: true,
      status: "APPROVED",
      reason: "",
      handoverNote: "",
    });
    setRequestModalOpen(true);
  };

  const openEditRequestModal = (record) => {
    setEditingRequest(record);
    setSelectedFile(null);
    setAiResult(
      record.aiExtracted?.used
        ? {
            summary: record.aiExtracted.summary,
            confidence: record.aiExtracted.confidence,
            model: record.aiExtracted.model,
          }
        : null
    );
    requestForm.setFieldsValue({
      userId: record.user?._id || record.user,
      leaveType: record.leaveType || "ANNUAL_LEAVE",
      dateRange: [dayjs(record.startDate), dayjs(record.endDate)],
      leaveDays: record.leaveDays,
      deductAnnualLeave: record.deductAnnualLeave !== false,
      status: record.status || "APPROVED",
      reason: record.reason || "",
      handoverNote: record.handoverNote || "",
    });
    setRequestModalOpen(true);
  };

  const handleAnalyzeWithAI = async () => {
    if (!selectedFile) {
      message.warning("Vui lòng chọn file đơn xin nghỉ phép (PDF, ảnh hoặc Word .docx) trước khi phân tích AI");
      return;
    }
    setParsingAI(true);
    try {
      const res = await parseLeaveFormWithAI(selectedFile);
      const data = res?.data;
      if (!data) {
        message.warning("Gemini AI không trích xuất được dữ liệu từ file");
        return;
      }
      setAiResult(data);

      const updates = {};
      if (data.matchedUserId) updates.userId = data.matchedUserId;
      if (data.leaveType) {
        updates.leaveType = data.leaveType;
        updates.deductAnnualLeave = data.leaveType === "ANNUAL_LEAVE";
      }
      if (data.startDate && data.endDate) {
        const start = dayjs(data.startDate);
        const end = dayjs(data.endDate);
        if (start.isValid() && end.isValid()) {
          updates.dateRange = [start, end];
        }
      }
      if (data.leaveDays) updates.leaveDays = Number(data.leaveDays);
      if (data.reason) updates.reason = data.reason;
      if (data.handoverNote) updates.handoverNote = data.handoverNote;

      requestForm.setFieldsValue(updates);
      message.success("Gemini AI đã trích xuất thông tin đơn nghỉ phép thành công!");
    } catch (error) {
      message.error(error?.response?.data?.message || "Phân tích đơn bằng Gemini AI thất bại");
    } finally {
      setParsingAI(false);
    }
  };

  const handleSaveRequest = async () => {
    try {
      const values = await requestForm.validateFields();
      setSavingRequest(true);
      const [start, end] = values.dateRange || [];
      const formData = new FormData();
      formData.append("userId", values.userId);
      formData.append("leaveType", values.leaveType);
      formData.append("startDate", start.format("YYYY-MM-DD"));
      formData.append("endDate", end.format("YYYY-MM-DD"));
      formData.append("leaveDays", String(values.leaveDays));
      formData.append("deductAnnualLeave", String(Boolean(values.deductAnnualLeave)));
      formData.append("status", values.status);
      formData.append("reason", values.reason || "");
      formData.append("handoverNote", values.handoverNote || "");

      if (aiResult) {
        formData.append("aiUsed", "true");
        formData.append("aiConfidence", String(aiResult.confidence || 0));
        formData.append("aiSummary", aiResult.summary || "");
        formData.append("aiModel", aiResult.model || "");
      }
      if (selectedFile) {
        formData.append("file", selectedFile);
      }

      if (editingRequest) {
        await updateLeaveRequest(editingRequest._id, formData);
        message.success("Đã cập nhật đơn nghỉ phép và tính lại quỹ phép còn lại");
      } else {
        await createLeaveRequest(formData);
        message.success("Đã ghi nhận đơn nghỉ phép và cập nhật số ngày phép còn lại");
      }

      setRequestModalOpen(false);
      await Promise.all([loadSummary(), loadRequests()]);
    } catch (error) {
      if (error?.errorFields) return;
      message.error(error?.response?.data?.message || "Không thể lưu đơn nghỉ phép");
    } finally {
      setSavingRequest(false);
    }
  };

  const handleDeleteRequest = async (id) => {
    try {
      await deleteLeaveRequest(id);
      message.success("Đã xóa đơn nghỉ phép và hoàn lại số ngày phép (nếu có)");
      await Promise.all([loadSummary(), loadRequests()]);
    } catch (error) {
      message.error(error?.response?.data?.message || "Xóa đơn nghỉ phép thất bại");
    }
  };

  const handleDateRangeChange = (dates) => {
    if (dates && dates[0] && dates[1]) {
      const diff = dates[1].startOf("day").diff(dates[0].startOf("day"), "day") + 1;
      if (diff > 0) {
        requestForm.setFieldValue("leaveDays", diff);
      }
    }
  };

  const handleLeaveTypeChange = (value) => {
    requestForm.setFieldValue("deductAnnualLeave", value === "ANNUAL_LEAVE");
  };

  const handleAttachmentAction = async (record, download = false) => {
    const att = record.attachment || {};
    const directUrl = att.fileUrl || att.webViewLink;
    try {
      const response = await fetchLeaveAttachmentBlob(record._id, download);
      const mime = att.mimeType || response.headers?.["content-type"] || "application/octet-stream";
      const blob = new Blob([response.data], { type: mime });
      const blobUrl = window.URL.createObjectURL(blob);
      if (download) {
        const link = document.createElement("a");
        link.href = blobUrl;
        link.setAttribute("download", att.fileName || "don_nghi_phep");
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
      } else {
        window.open(blobUrl, "_blank", "noopener,noreferrer");
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
      }
    } catch (error) {
      if (!download && directUrl) {
        window.open(directUrl, "_blank", "noopener,noreferrer");
        return;
      }
      message.error(error?.response?.data?.message || "Không thể mở tệp đính kèm");
    }
  };

  const summaryColumns = [
    {
      title: "Họ và tên",
      dataIndex: "name",
      key: "name",
      width: 210,
      fixed: "left",
      render: (text, record) => (
        <div>
          <div className="font-semibold text-slate-800">{text}</div>
          <div className="text-xs text-slate-500">{record.position || "Nhân sự"}</div>
        </div>
      ),
    },
    {
      title: "Đơn vị công tác",
      dataIndex: "departmentName",
      key: "departmentName",
      width: 200,
    },
    {
      title: "Ngày vào làm",
      dataIndex: "workStartDate",
      key: "workStartDate",
      width: 120,
      align: "center",
      render: (val) => (val ? dayjs(val).format("DD/MM/YYYY") : <Text type="secondary">Chưa nhập</Text>),
    },
    {
      title: "Thâm niên",
      dataIndex: "seniorityYears",
      key: "seniorityYears",
      width: 100,
      align: "center",
      render: (years) => (years > 0 ? <Tag color="cyan">{years} năm</Tag> : "0 năm"),
    },
    {
      title: "Phép chuẩn",
      dataIndex: "baseDays",
      key: "baseDays",
      width: 100,
      align: "center",
      render: (v) => <span className="font-medium">{v}</span>,
    },
    {
      title: "Thâm niên (+)",
      dataIndex: "seniorityDays",
      key: "seniorityDays",
      width: 110,
      align: "center",
      render: (v) => (v > 0 ? <Tag color="blue">+{v}</Tag> : <span>0</span>),
    },
    {
      title: "Tổng được hưởng",
      dataIndex: "totalEntitledDays",
      key: "totalEntitledDays",
      width: 130,
      align: "center",
      render: (v) => <Tag color="geekblue" className="font-semibold text-sm">{v} ngày</Tag>,
    },
    {
      title: "Đã nghỉ phép năm",
      dataIndex: "usedAnnualDays",
      key: "usedAnnualDays",
      width: 135,
      align: "center",
      render: (v) => (
        <span className={v > 0 ? "font-semibold text-amber-600" : "text-slate-500"}>
          {v} ngày
        </span>
      ),
    },
    {
      title: "Còn lại",
      dataIndex: "remainingDays",
      key: "remainingDays",
      width: 120,
      align: "center",
      render: (v) => (
        <Tag color={v <= 0 ? "red" : v <= 3 ? "orange" : "green"} className="font-semibold text-sm">
          {v} ngày
        </Tag>
      ),
    },
    {
      title: "Nghỉ khác (K/trừ phép)",
      dataIndex: "otherLeaveDays",
      key: "otherLeaveDays",
      width: 145,
      align: "center",
      render: (v) => (v > 0 ? `${v} ngày` : "0"),
    },
    {
      title: "Thao tác",
      key: "actions",
      width: 165,
      fixed: "right",
      align: "center",
      render: (_, record) => {
        const canCreateForUser = canManage || isDeptLeader || record.userId === currentUserId;
        if (!canManage && !canCreateForUser) return null;
        return (
          <Space size="small">
            {canManage && (
              <Tooltip title="Cập nhật quỹ phép & thâm niên">
                <Button size="small" icon={<EditOutlined />} onClick={() => openQuotaModal(record)}>
                  Quỹ phép
                </Button>
              </Tooltip>
            )}
            {canCreateForUser && (
              <Tooltip title="Cập nhật đơn nghỉ phép cho nhân sự này">
                <Button
                  size="small"
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={() => openCreateRequestModal(record.userId)}
                />
              </Tooltip>
            )}
          </Space>
        );
      },
    },
  ];

  const requestColumns = [
    {
      title: "Nhân sự",
      dataIndex: "userName",
      key: "userName",
      width: 190,
      render: (text, record) => (
        <div>
          <div className="font-semibold text-slate-800">{text}</div>
          <div className="text-xs text-slate-500">{record.departmentName}</div>
        </div>
      ),
    },
    {
      title: "Loại nghỉ phép",
      dataIndex: "leaveType",
      key: "leaveType",
      width: 210,
      render: (val, record) => {
        const meta = LEAVE_TYPE_MAP[val] || { label: val, color: "default" };
        return (
          <div>
            <Tag color={meta.color}>{meta.label}</Tag>
            {record.deductAnnualLeave ? (
              <div className="text-[11px] text-amber-600 mt-0.5">Trừ quỹ phép năm</div>
            ) : (
              <div className="text-[11px] text-emerald-600 mt-0.5">Không trừ phép năm</div>
            )}
          </div>
        );
      },
    },
    {
      title: "Thời gian nghỉ",
      key: "period",
      width: 180,
      render: (_, record) => (
        <div>
          <div className="font-medium">
            {dayjs(record.startDate).format("DD/MM/YYYY")} - {dayjs(record.endDate).format("DD/MM/YYYY")}
          </div>
          <Tag color="blue" className="mt-1">
            {record.leaveDays} ngày
          </Tag>
        </div>
      ),
    },
    {
      title: "Lý do & Bàn giao",
      key: "reason",
      width: 250,
      render: (_, record) => (
        <div className="text-xs space-y-1">
          <div>
            <Text strong>Lý do:</Text> {record.reason || "Không ghi"}
          </div>
          {record.handoverNote && (
            <div className="text-slate-600">
              <Text strong>Bàn giao:</Text> {record.handoverNote}
            </div>
          )}
          {record.aiExtracted?.used && (
            <Tag icon={<RobotOutlined />} color="purple">
              AI trích xuất (
              {typeof record.aiExtracted.confidence === "number" ||
              /^\d+(\.\d+)?$/.test(String(record.aiExtracted.confidence || ""))
                ? `${record.aiExtracted.confidence}%`
                : record.aiExtracted.confidence || "AI"}
              )
            </Tag>
          )}
        </div>
      ),
    },
    {
      title: "Trạng thái",
      dataIndex: "status",
      key: "status",
      width: 140,
      align: "center",
      render: (val) => {
        const meta = STATUS_MAP[val] || { label: val, color: "default" };
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: "Đơn đính kèm",
      key: "attachment",
      width: 170,
      align: "center",
      render: (_, record) => {
        const att = record.attachment || {};
        const hasAttachment = Boolean(
          att.fileUrl || att.webViewLink || att.fileId || att.localPath || att.fileName
        );
        if (!hasAttachment) {
          return (
            <Text type="secondary" className="text-xs">
              Không có
            </Text>
          );
        }
        return (
          <Space size="small">
            <Tooltip title={att.fileName ? `Xem: ${att.fileName}` : "Xem tệp đính kèm"}>
              <Button
                size="small"
                icon={<EyeOutlined />}
                onClick={() => handleAttachmentAction(record, false)}
              >
                Xem
              </Button>
            </Tooltip>
            <Tooltip title="Tải xuống tệp đính kèm">
              <Button
                size="small"
                type="primary"
                ghost
                icon={<DownloadOutlined />}
                onClick={() => handleAttachmentAction(record, true)}
              >
                Tải
              </Button>
            </Tooltip>
          </Space>
        );
      },
    },
    {
      title: "Thao tác",
      key: "actions",
      width: 110,
      align: "center",
      render: (_, record) => {
        const reqUserId = record.user?._id || record.user;
        const canEditReq = canManage || isDeptLeader || reqUserId === currentUserId;
        const canDeleteReq =
          isAdmin || (record.status !== "APPROVED" && canEditReq);
        if (!canEditReq && !canDeleteReq) return null;
        return (
          <Space size="small">
            {canEditReq && (
              <Tooltip title="Sửa đơn nghỉ phép">
                <Button size="small" icon={<EditOutlined />} onClick={() => openEditRequestModal(record)} />
              </Tooltip>
            )}
            {canDeleteReq ? (
              <Popconfirm
                title="Xóa đơn nghỉ phép này?"
                description="Nếu đơn đã trừ phép năm, hệ thống sẽ tự động hoàn lại ngày phép."
                okText="Xóa"
                cancelText="Hủy"
                onConfirm={() => handleDeleteRequest(record._id)}
              >
                <Button size="small" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            ) : (
              record.status === "APPROVED" && (
                <Tooltip title="Đơn đã duyệt không được phép xóa (chỉ Admin có quyền xóa)">
                  <Button size="small" danger disabled icon={<DeleteOutlined />} />
                </Tooltip>
              )
            )}
          </Space>
        );
      },
    },
  ];

  return (
    <div className="p-4 md:p-6 space-y-5 bg-slate-50 min-h-screen">
      <div className="rounded-2xl bg-gradient-to-r from-blue-700 via-indigo-700 to-sky-600 p-5 md:p-6 text-white shadow-md">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-blue-100 text-xs uppercase tracking-wider font-semibold mb-1">
              <CalendarOutlined />
              <span>Bộ luật Lao động 2019 (Điều 113, 114, 115) • Tích hợp Gemini AI</span>
            </div>
            <Title level={3} style={{ color: "#fff", margin: 0 }}>
              Quản Lý Nghỉ Phép &amp; Quỹ Phép Năm
            </Title>
            <Text style={{ color: "rgba(255,255,255,0.88)" }}>
              Theo dõi ngày phép được hưởng, thâm niên công tác, upload đơn nghỉ phép để AI tự động trích xuất và trừ quỹ phép còn lại.
            </Text>
          </div>
          <Space wrap>
            <Button
              icon={<InfoCircleOutlined />}
              onClick={() => setLawModalOpen(true)}
              style={{ background: "rgba(255,255,255,0.16)", color: "#fff", borderColor: "rgba(255,255,255,0.35)" }}
            >
              Quy định Luật LĐ
            </Button>
            <Button
              icon={<DownloadOutlined />}
              loading={exporting}
              onClick={handleExportExcel}
              style={{ background: "#fff", color: "#1d4ed8", borderColor: "#fff", fontWeight: 600 }}
            >
              Xuất Excel
            </Button>
            {canManage && (
              <Button
                icon={<SyncOutlined />}
                loading={syncingQuotas}
                onClick={handleSyncQuotas}
                style={{ background: "rgba(255,255,255,0.16)", color: "#fff", borderColor: "rgba(255,255,255,0.35)" }}
              >
                Đồng bộ quỹ phép
              </Button>
            )}
            <Button
              type="primary"
              icon={<RobotOutlined />}
              onClick={() => openCreateRequestModal()}
              style={{ background: "#10b981", borderColor: "#10b981", fontWeight: 600 }}
            >
              Cập nhật đơn (AI)
            </Button>
          </Space>
        </div>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={12} md={6}>
          <Card bordered={false} className="shadow-sm rounded-xl">
            <Statistic
              title="Tổng nhân sự theo dõi"
              value={kpiStats.totalStaff}
              prefix={<TeamOutlined className="text-blue-600" />}
              suffix="người"
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card bordered={false} className="shadow-sm rounded-xl">
            <Statistic
              title={`Tổng phép được hưởng (${year})`}
              value={kpiStats.totalEntitled}
              prefix={<CalendarOutlined className="text-indigo-600" />}
              suffix="ngày"
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card bordered={false} className="shadow-sm rounded-xl">
            <Statistic
              title="Đã nghỉ phép năm"
              value={kpiStats.totalUsed}
              prefix={<ClockCircleOutlined className="text-amber-500" />}
              suffix="ngày"
              valueStyle={{ color: "#d97706" }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card bordered={false} className="shadow-sm rounded-xl">
            <Statistic
              title="Tổng phép còn lại"
              value={kpiStats.totalRemaining}
              prefix={<CheckCircleOutlined className="text-emerald-600" />}
              suffix="ngày"
              valueStyle={{ color: "#059669" }}
            />
          </Card>
        </Col>
      </Row>

      <Card bordered={false} className="shadow-sm rounded-xl">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <Select value={year} onChange={setYear} options={yearOptions} style={{ width: 130 }} />
          {canViewAll && (
            <Select
              allowClear
              placeholder="Tất cả đơn vị công tác"
              value={departmentFilter}
              onChange={setDepartmentFilter}
              style={{ width: 240 }}
              showSearch
              optionFilterProp="label"
              options={departments.map((d) => ({
                value: d._id,
                label: d.departmentName || d.name,
              }))}
            />
          )}
          <Input
            allowClear
            prefix={<SearchOutlined className="text-slate-400" />}
            placeholder="Tìm nhanh theo họ tên, email, đơn vị, lý do..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 290 }}
          />
          {activeTab === "requests" && (
            <>
              <Select
                allowClear
                placeholder="Loại nghỉ phép"
                value={leaveTypeFilter}
                onChange={setLeaveTypeFilter}
                style={{ width: 210 }}
                options={LEAVE_TYPE_OPTIONS}
              />
              <Select
                allowClear
                placeholder="Trạng thái"
                value={statusFilter}
                onChange={setStatusFilter}
                style={{ width: 170 }}
                options={STATUS_OPTIONS}
              />
            </>
          )}
        </div>

        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          tabBarExtraContent={
            activeTab === "summary" ? (
              <Space size="small">
                <Segmented
                  size="small"
                  value={viewMode}
                  onChange={setViewMode}
                  options={[
                    { label: "Nhóm theo đơn vị", value: "grouped" },
                    { label: "Danh sách phẳng", value: "flat" },
                  ]}
                />
                {viewMode === "grouped" && groupedDepartments.length > 0 && (
                  <Button
                    size="small"
                    onClick={() =>
                      setExpandedDeptKeys(
                        expandedDeptKeys.length === groupedDepartments.length
                          ? []
                          : groupedDepartments.map((g) => g.key)
                      )
                    }
                  >
                    {expandedDeptKeys.length === groupedDepartments.length ? "Thu gọn" : "Mở tất cả"}
                  </Button>
                )}
              </Space>
            ) : null
          }
          items={[
            {
              key: "summary",
              label: `Quỹ phép năm nhân sự (${filteredSummaryRows.length})`,
              children:
                viewMode === "grouped" ? (
                  <Collapse
                    activeKey={expandedDeptKeys}
                    onChange={(keys) => setExpandedDeptKeys(Array.isArray(keys) ? keys : [keys])}
                    items={groupedDepartments.map((group) => ({
                      key: group.key,
                      label: (
                        <div className="flex flex-wrap items-center justify-between gap-2 pr-2">
                          <Space>
                            <Text strong className="text-slate-800">
                              {group.departmentName}
                            </Text>
                            <Tag color="blue">{group.rows.length} nhân sự</Tag>
                          </Space>
                          <Space size="small" wrap>
                            <Tag color="geekblue">Được hưởng: {group.totalEntitled} ngày</Tag>
                            <Tag color="gold">Đã nghỉ: {group.totalUsed} ngày</Tag>
                            <Tag color="green">Còn lại: {group.totalRemaining} ngày</Tag>
                          </Space>
                        </div>
                      ),
                      children: (
                        <Table
                          rowKey="userId"
                          loading={loadingSummary}
                          columns={summaryColumns}
                          dataSource={group.rows}
                          scroll={{ x: 1350 }}
                          pagination={{
                            pageSize: 10,
                            showSizeChanger: true,
                            pageSizeOptions: ["10", "20", "50"],
                            hideOnSinglePage: true,
                            showTotal: (t) => `Tổng ${t} nhân sự`,
                          }}
                          size="small"
                        />
                      ),
                    }))}
                  />
                ) : (
                  <Table
                    rowKey="userId"
                    loading={loadingSummary}
                    columns={summaryColumns}
                    dataSource={filteredSummaryRows}
                    scroll={{ x: 1350 }}
                    pagination={{
                      pageSize: 15,
                      showSizeChanger: true,
                      pageSizeOptions: ["10", "15", "30", "50", "100"],
                      showTotal: (t) => `Tổng ${t} nhân sự`,
                    }}
                  />
                ),
            },
            {
              key: "requests",
              label: `Danh sách đơn nghỉ phép (${filteredRequestRows.length})`,
              children: (
                <Table
                  rowKey="_id"
                  loading={loadingRequests}
                  columns={requestColumns}
                  dataSource={filteredRequestRows}
                  scroll={{ x: 1180 }}
                  pagination={{ pageSize: 15, showSizeChanger: true, showTotal: (t) => `Tổng ${t} đơn` }}
                />
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title={`Cập nhật quỹ phép năm ${year} - ${editingQuotaUser?.name || ""}`}
        open={quotaModalOpen}
        onCancel={() => setQuotaModalOpen(false)}
        onOk={handleSaveQuota}
        confirmLoading={savingQuota}
        okText="Lưu quỹ phép"
        cancelText="Hủy"
      >
        <Form form={quotaForm} layout="vertical" className="mt-3">
          <Form.Item label="Ngày vào làm chính thức" name="workStartDate">
            <DatePicker format="DD/MM/YYYY" style={{ width: "100%" }} placeholder="Chọn ngày bắt đầu làm việc" />
          </Form.Item>
          <Form.Item
            label="Tự động tính ngày phép thâm niên (+1 ngày / đủ 5 năm)"
            name="autoCalculateSeniority"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                label="Số ngày phép chuẩn (Điều 113)"
                name="baseDays"
                rules={[{ required: true, message: "Nhập số ngày phép chuẩn" }]}
              >
                <Select
                  options={[
                    { value: 12, label: "12 ngày (Điều kiện bình thường)" },
                    { value: 14, label: "14 ngày (Nặng nhọc / chưa thành niên)" },
                    { value: 16, label: "16 ngày (Đặc biệt nặng nhọc)" },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Ngày phép thâm niên (Điều 114)" name="seniorityDays">
                <InputNumber min={0} max={20} style={{ width: "100%" }} disabled={Boolean(watchedAutoSeniority)} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item label="Phép tồn năm trước chuyển sang" name="carriedOverDays">
                <InputNumber min={0} max={30} step={0.5} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Điều chỉnh cộng/trừ khác" name="adjustedDays">
                <InputNumber min={-30} max={30} step={0.5} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item label="Ghi chú" name="note">
            <Input.TextArea rows={2} placeholder="Ví dụ: Điều chỉnh theo quyết định tiếp nhận..." />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          <Space>
            <RobotOutlined className="text-emerald-600" />
            <span>{editingRequest ? "Cập nhật đơn nghỉ phép" : "Ghi nhận đơn nghỉ phép (Hỗ trợ Gemini AI)"}</span>
          </Space>
        }
        open={requestModalOpen}
        onCancel={() => setRequestModalOpen(false)}
        onOk={handleSaveRequest}
        confirmLoading={savingRequest}
        okText={editingRequest ? "Lưu thay đổi" : "Lưu & Trừ ngày phép"}
        cancelText="Hủy"
        width={760}
      >
        <div className="space-y-4 mt-2">
          <div className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 p-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <div className="font-semibold text-emerald-900 flex items-center gap-2">
                  <UploadOutlined />
                  <span>Upload đơn xin nghỉ phép (PDF, Ảnh scan hoặc Word .docx)</span>
                </div>
                <div className="text-xs text-emerald-700 mt-0.5">
                  Hệ thống sẽ lưu file lên Google Drive và dùng Gemini AI đọc tự động họ tên, thời gian nghỉ, số ngày và lý do.
                </div>
              </div>
              <Space>
                <Upload
                  maxCount={1}
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.docx"
                  beforeUpload={(file) => {
                    setSelectedFile(file);
                    return false;
                  }}
                  onRemove={() => setSelectedFile(null)}
                  fileList={selectedFile ? [selectedFile] : []}
                >
                  <Button icon={<UploadOutlined />}>Chọn file đơn</Button>
                </Upload>
                <Button
                  type="primary"
                  icon={<RobotOutlined />}
                  loading={parsingAI}
                  disabled={!selectedFile}
                  onClick={handleAnalyzeWithAI}
                  style={{ background: "#059669", borderColor: "#059669" }}
                >
                  Phân tích bằng Gemini AI
                </Button>
              </Space>
            </div>
            {aiResult && (
              <Alert
                className="mt-3"
                type="success"
                showIcon
                message={`Gemini AI (${aiResult.model || "Gemini"}) đã trích xuất dữ liệu (Độ tin cậy: ${aiResult.confidence || 0}%)`}
                description={aiResult.summary}
              />
            )}
          </div>

          <Form form={requestForm} layout="vertical">
            <Row gutter={12}>
              <Col xs={24} md={12}>
                <Form.Item
                  label="Nhân sự nghỉ phép"
                  name="userId"
                  rules={[{ required: true, message: "Vui lòng chọn nhân sự" }]}
                >
                  <Select
                    showSearch
                    placeholder="Chọn nhân sự"
                    optionFilterProp="label"
                    disabled={Boolean(editingRequest) || (!canManage && !isDeptLeader)}
                    options={summaryRows.map((u) => ({
                      value: u.userId,
                      label: `${u.name} (${u.departmentName}) - Còn ${u.remainingDays} ngày`,
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  label="Loại nghỉ phép"
                  name="leaveType"
                  rules={[{ required: true, message: "Vui lòng chọn loại nghỉ phép" }]}
                >
                  <Select options={LEAVE_TYPE_OPTIONS} onChange={handleLeaveTypeChange} />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={12}>
              <Col xs={24} md={12}>
                <Form.Item
                  label="Từ ngày - Đến ngày"
                  name="dateRange"
                  rules={[{ required: true, message: "Vui lòng chọn khoảng thời gian nghỉ" }]}
                >
                  <RangePicker format="DD/MM/YYYY" style={{ width: "100%" }} onChange={handleDateRangeChange} />
                </Form.Item>
              </Col>
              <Col xs={12} md={6}>
                <Form.Item
                  label="Số ngày nghỉ"
                  name="leaveDays"
                  rules={[{ required: true, message: "Nhập số ngày nghỉ" }]}
                >
                  <InputNumber min={0.5} max={365} step={0.5} style={{ width: "100%" }} />
                </Form.Item>
              </Col>
              <Col xs={12} md={6}>
                <Form.Item label="Trạng thái" name="status" rules={[{ required: true }]}>
                  <Select options={STATUS_OPTIONS} />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item
              label="Tự động trừ vào quỹ phép năm"
              name="deductAnnualLeave"
              valuePropName="checked"
            >
              <Switch checkedChildren="Có trừ phép năm" unCheckedChildren="Không trừ phép năm" />
            </Form.Item>

            {selectedStaffSummary && (
              <Alert
                className="mb-4"
                type={projectedRemaining !== null && projectedRemaining < 0 ? "warning" : "info"}
                showIcon
                message={
                  <span>
                    Quỹ phép của <Text strong>{selectedStaffSummary.name}</Text>: Được hưởng{" "}
                    <Text strong>{selectedStaffSummary.totalEntitledDays}</Text> ngày • Đã dùng{" "}
                    <Text strong>{selectedStaffSummary.usedAnnualDays}</Text> ngày • Hiện còn{" "}
                    <Text strong>{selectedStaffSummary.remainingDays}</Text> ngày{" "}
                    {projectedRemaining !== null && (
                      <span>
                        → Dự kiến sau khi lưu còn <Text strong>{projectedRemaining}</Text> ngày
                      </span>
                    )}
                  </span>
                }
              />
            )}

            <Form.Item label="Lý do nghỉ phép" name="reason">
              <Input.TextArea rows={2} placeholder="Nhập lý do nghỉ phép..." />
            </Form.Item>

            <Form.Item label="Người nhận bàn giao / Ghi chú công việc" name="handoverNote">
              <Input.TextArea rows={2} placeholder="Nhập thông tin bàn giao công việc trong thời gian nghỉ..." />
            </Form.Item>
          </Form>
        </div>
      </Modal>

      <Modal
        title="Quy định nghỉ phép theo Bộ luật Lao động 2019"
        open={lawModalOpen}
        onCancel={() => setLawModalOpen(false)}
        footer={[
          <Button key="close" type="primary" onClick={() => setLawModalOpen(false)}>
            Đã hiểu
          </Button>,
        ]}
      >
        <div className="space-y-3 text-sm text-slate-700">
          <div>
            <Text strong>1. Điều 113 - Nghỉ hằng năm:</Text>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>12 ngày làm việc đối với người làm công việc trong điều kiện bình thường.</li>
              <li>14 ngày làm việc đối với người lao động chưa thành niên, khuyết tật, hoặc làm nghề nặng nhọc, độc hại.</li>
              <li>16 ngày làm việc đối với người làm nghề đặc biệt nặng nhọc, độc hại, nguy hiểm.</li>
            </ul>
          </div>
          <Divider className="my-2" />
          <div>
            <Text strong>2. Điều 114 - Ngày nghỉ hằng năm tăng thêm theo thâm niên:</Text>
            <p className="mt-1 mb-0">
              Cứ đủ 05 năm làm việc cho một người sử dụng lao động thì số ngày nghỉ hằng năm của người lao động được tăng thêm tương ứng 01 ngày.
            </p>
          </div>
          <Divider className="my-2" />
          <div>
            <Text strong>3. Điều 115 - Nghỉ việc riêng vẫn hưởng nguyên lương (Không trừ phép năm):</Text>
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>Kết hôn: nghỉ 03 ngày.</li>
              <li>Con đẻ, con nuôi kết hôn: nghỉ 01 ngày.</li>
              <li>Cha đẻ, mẹ đẻ, cha nuôi, mẹ nuôi; vợ/chồng; con đẻ, con nuôi chết: nghỉ 03 ngày.</li>
            </ul>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default LeaveManagementPage;
