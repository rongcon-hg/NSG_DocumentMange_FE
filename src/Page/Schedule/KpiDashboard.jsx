import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
    Card, Row, Col, Statistic, Select, Button, Table, Tag, Progress, 
    Space, Typography, Spin, Empty, Drawer, Tooltip, Badge, Divider, Input,
    DatePicker, Modal, Rate, InputNumber, message, Result, Pagination, Checkbox
} from 'antd';
import { 
    TrophyOutlined, CheckCircleOutlined, ClockCircleOutlined, 
    ExclamationCircleOutlined, ExportOutlined, ReloadOutlined, 
    EyeOutlined, StarFilled, UserOutlined, TeamOutlined, FireOutlined, SearchOutlined,
    SyncOutlined, FilterOutlined, ClearOutlined, SortAscendingOutlined, PrinterOutlined,
    HistoryOutlined, CheckCircleFilled, CaretRightOutlined, FileExcelOutlined,
    PaperClipOutlined, FileTextOutlined, DownloadOutlined
} from '@ant-design/icons';
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip, CartesianGrid } from 'recharts';
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import Cookies from 'js-cookie';
import { jwtDecode } from 'jwt-decode';
import { getKpiStats, evaluateTask } from '../../api/taskApi';
import { getAllDepartments } from '../../api/DepartmentAPI';
import { getAllUsers, getUserInfo } from '../../api/auth';
import OfficerEvaluationModal from '../../components/Schedule/OfficerEvaluationModal';

const { Title, Text } = Typography;
const { Option } = Select;

// Helper xóa dấu tiếng Việt phục vụ tìm kiếm thông minh
const removeVietnameseTones = (str) => {
    if (!str) return '';
    return str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .toLowerCase();
};

// Helper định dạng hạn chót công việc: nếu là hạn cả ngày (00:00, 07:00, 23:59) thì hiển thị DD/MM/YYYY (Hết ngày)
const formatTaskDeadline = (dateStr) => {
    if (!dateStr) return '';
    const d = dayjs(dateStr);
    const h = d.hour();
    const m = d.minute();
    if ((h === 7 && m === 0) || (h === 0 && m === 0) || (h === 23 && m === 59)) {
        return `${d.format('DD/MM/YYYY')} (Hết ngày)`;
    }
    return d.format('DD/MM/YYYY HH:mm');
};

const KpiDashboard = () => {
    const navigate = useNavigate();
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;

    const [loading, setLoading] = useState(false);
    const [statsData, setStatsData] = useState(null);
    const [departments, setDepartments] = useState([]);
    const [users, setUsers] = useState([]);

    // Filters
    const [selectedMonth, setSelectedMonth] = useState(currentMonth);
    const [selectedQuarter, setSelectedQuarter] = useState(null);
    const [selectedYear, setSelectedYear] = useState(currentYear);
    const [selectedDept, setSelectedDept] = useState(null);
    const [selectedUser, setSelectedUser] = useState(null);
    const [keywordSearch, setKeywordSearch] = useState('');
    const [tableCurrentPage, setTableCurrentPage] = useState(1);
    const [tablePageSize, setTablePageSize] = useState(10);

    // Detail Drawer & Smart Filters
    const [selectedUserDetail, setSelectedUserDetail] = useState(null);
    const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [drawerStatusFilter, setDrawerStatusFilter] = useState('ALL');
    const [drawerKeyword, setDrawerKeyword] = useState('');
    const [drawerRoleFilter, setDrawerRoleFilter] = useState('ALL');
    const [drawerPriorityFilter, setDrawerPriorityFilter] = useState('ALL');
    const [drawerEvalFilter, setDrawerEvalFilter] = useState('ALL');
    const [drawerSortBy, setDrawerSortBy] = useState('DEADLINE_DESC');
    const [drawerCurrentPage, setDrawerCurrentPage] = useState(1);
    const [drawerPageSize, setDrawerPageSize] = useState(5);
    const [expandedHistoryTaskId, setExpandedHistoryTaskId] = useState(null);

    const resetDrawerFilters = useCallback(() => {
        setDrawerStatusFilter('ALL');
        setDrawerKeyword('');
        setDrawerRoleFilter('ALL');
        setDrawerPriorityFilter('ALL');
        setDrawerEvalFilter('ALL');
        setDrawerSortBy('DEADLINE_DESC');
        setDrawerCurrentPage(1);
    }, []);

    const hasActiveDrawerFilters = useMemo(() => {
        return drawerStatusFilter !== 'ALL' || 
            drawerKeyword.trim() !== '' || 
            drawerRoleFilter !== 'ALL' || 
            drawerPriorityFilter !== 'ALL' || 
            drawerEvalFilter !== 'ALL' || 
            drawerSortBy !== 'DEADLINE_DESC';
    }, [drawerStatusFilter, drawerKeyword, drawerRoleFilter, drawerPriorityFilter, drawerEvalFilter, drawerSortBy]);

    // User role & Task evaluation modal state (Theo chuẩn Phụ lục 4)
    const [currentUserRole, setCurrentUserRole] = useState('');
    const [evaluatingTask, setEvaluatingTask] = useState(null);
    const [evalScore, setEvalScore] = useState(80);
    const [evalRating, setEvalRating] = useState(4);
    const [evalProgressRate, setEvalProgressRate] = useState(100);
    const [evalQualityRate, setEvalQualityRate] = useState(100);
    const [evalIsExceeded, setEvalIsExceeded] = useState(false);
    const [evalBonusScore, setEvalBonusScore] = useState(0);
    const [evalFeedback, setEvalFeedback] = useState('');
    const [isEvalModalVisible, setIsEvalModalVisible] = useState(false);
    const [isSubmittingEval, setIsSubmittingEval] = useState(false);

    // Phiếu đánh giá xếp loại viên chức NĐ 90/2020/NĐ-CP
    const [isOfficerEvalModalVisible, setIsOfficerEvalModalVisible] = useState(false);
    const [officerEvalTarget, setOfficerEvalTarget] = useState(null);

    const [currentUserId, setCurrentUserId] = useState(null);
    const [userDeptId, setUserDeptId] = useState(null);
    const [userDeptCode, setUserDeptCode] = useState(null);

    useEffect(() => {
        const token = Cookies.get("accessToken");
        if (token) {
            try {
                const decoded = jwtDecode(token);
                const role = decoded?.role || '';
                setCurrentUserRole(role);
                const userId = decoded?.userId;
                if (userId) {
                    setCurrentUserId(userId);
                    if (role === 'chuyenvien') {
                        setSelectedUser(userId);
                    }
                    getUserInfo(userId).then(res => {
                        if (res && res.success && res.data) {
                            const dept = res.data.department;
                            const dId = typeof dept === 'object' ? dept?._id : dept;
                            const dCode = typeof dept === 'object' ? dept?.departmentCode : null;
                            setUserDeptId(dId || null);
                            setUserDeptCode(dCode || null);

                            const isUserBGH = role === 'admin' || role === 'manager' || role === 'bgh' || dCode === 'BGH';
                            if (!isUserBGH && dId) {
                                setSelectedDept(dId);
                            }
                        }
                    }).catch(e => {
                        console.error("Error fetching user profile in KpiDashboard:", e);
                    });
                }
            } catch (e) {
                console.error("Error decoding token in KpiDashboard:", e);
            }
        }
    }, []);

    // Nhóm BGH gồm: vai trò admin, manager, bgh, hoặc phòng ban BGH
    const isBGH = currentUserRole === 'admin' || currentUserRole === 'manager' || currentUserRole === 'bgh' || userDeptCode === 'BGH';
    const isCapTruong = currentUserRole === 'staff' || currentUserRole === 'captruong';
    const isChuyenVien = currentUserRole === 'chuyenvien';
    const canEvaluate = isBGH || isCapTruong || currentUserRole === 'cappho';

    const handleOpenEvaluate = (task) => {
        setEvaluatingTask(task);
        const existing = task.evaluation;
        const qRate = existing?.qualityRate !== undefined ? existing.qualityRate : (existing?.score !== undefined ? existing.score : 100);
        const pRate = (existing?.evaluatedBy && existing?.progressRate !== undefined) ? existing.progressRate : (task.progressRate !== undefined ? task.progressRate : 100);
        setEvalQualityRate(qRate);
        setEvalProgressRate(pRate);
        setEvalRating(existing?.rating || Math.min(5, Math.max(1, Math.round(qRate / 20))));
        setEvalIsExceeded(existing?.isExceeded || false);
        setEvalBonusScore(existing?.bonusScore || 0);
        setEvalScore(qRate);
        setEvalFeedback(existing?.feedback || '');
        setIsEvalModalVisible(true);
    };

    const handleRatingChange = (val) => {
        setEvalRating(val);
        const score = val * 20;
        setEvalQualityRate(score);
        setEvalScore(score);
        if (val < 5 || evalProgressRate < 100) {
            setEvalIsExceeded(false);
        }
    };

    const handleSubmitEvaluate = async () => {
        if (!evaluatingTask) return;
        setIsSubmittingEval(true);
        try {
            const taskId = evaluatingTask.taskId || evaluatingTask._id;
            const res = await evaluateTask(taskId, {
                score: evalQualityRate,
                rating: evalRating,
                progressRate: evalProgressRate,
                qualityRate: evalQualityRate,
                isExceeded: evalIsExceeded,
                bonusScore: evalBonusScore,
                feedback: evalFeedback
            });
            if (res.success) {
                message.success("Đã lưu đánh giá chất lượng KPI theo Phụ lục 4 thành công!");
                setIsEvalModalVisible(false);
                await fetchKpiData();
                if (selectedUserDetail) {
                    const updatedDetails = (selectedUserDetail.details || []).map(t => {
                        if ((t.taskId || t._id) === taskId) {
                            const bScore = t.baseScore || (t.taskType === 'URGENT' ? 12 : 10);
                            const dRate = t.difficultyRate || 1.0;
                            const execS = Number((bScore * (0.3 * (evalProgressRate / 100) + 0.7 * (evalQualityRate / 100))).toFixed(2));
                            const actS = Number((execS * dRate).toFixed(2));
                            return {
                                ...t,
                                evaluation: {
                                    score: evalQualityRate,
                                    rating: evalRating,
                                    progressRate: evalProgressRate,
                                    qualityRate: evalQualityRate,
                                    isExceeded: evalIsExceeded,
                                    bonusScore: evalBonusScore,
                                    feedback: evalFeedback
                                },
                                progressRate: evalProgressRate,
                                qualityRate: evalQualityRate,
                                isExceeded: evalIsExceeded,
                                bonusScore: evalBonusScore,
                                executionScore: execS,
                                actualScore: actS,
                                qualityScore: evalQualityRate,
                                combinedTaskScore: Math.round((evalProgressRate * 0.3) + (evalQualityRate * 0.7))
                            };
                        }
                        return t;
                    });
                    setSelectedUserDetail(prev => ({
                        ...prev,
                        details: updatedDetails
                    }));
                }
            }
        } catch (err) {
            console.error("Error evaluating task:", err);
            message.error(err.response?.data?.message || "Lỗi khi lưu đánh giá KPI");
        } finally {
            setIsSubmittingEval(false);
        }
    };

    // Fetch Departments and Users for filters
    useEffect(() => {
        const fetchInitialData = async () => {
            try {
                const [deptRes, userRes] = await Promise.all([
                    getAllDepartments(),
                    getAllUsers()
                ]);
                const deptList = (deptRes?.AllDepartment || deptRes?.data || (Array.isArray(deptRes) ? deptRes : []))
                    .filter((d) => d && !d.departmentName?.toLowerCase().includes("giải thể"));
                setDepartments(deptList);
                if (userDeptId) {
                    const myDept = deptList.find(d => String(d._id) === String(userDeptId));
                    if (myDept && myDept.departmentCode === 'BGH') {
                        setUserDeptCode('BGH');
                    }
                }

                const rawUsers = userRes?.users || userRes?.data || (Array.isArray(userRes) ? userRes : []);
                // Lọc bỏ nhân viên bị vô hiệu hóa (role null) và tài khoản admin qlvb@nsgpc.edu.vn
                const validUsers = rawUsers.filter(u => {
                    if (!u.role || u.role === null) return false;
                    const email = (u.email || '').trim().toLowerCase();
                    if (email === 'qlvb@nsgpc.edu.vn') return false;
                    return true;
                });
                setUsers(validUsers);
            } catch (err) {
                console.error("Error fetching filter data:", err);
            }
        };
        fetchInitialData();
    }, [userDeptId]);

    // Nếu không thuộc BGH (ví dụ: cappho, staff) -> tự động khóa vào phòng ban của mình
    useEffect(() => {
        if (!isBGH && userDeptId) {
            setSelectedDept(userDeptId);
        }
    }, [isBGH, userDeptId]);

    // Lọc danh sách nhân viên:
    // - Chuyên viên (chuyenvien): BẮT BUỘC chỉ lọc và xem chính mình
    // - Nhóm BGH (admin, manager, hoặc đơn vị BGH): Có thể lọc tất cả nhân viên hoặc lọc theo phòng ban đã chọn
    // - Nhóm cấp phó (cappho): BẮT BUỘC chỉ lọc các nhân viên thuộc đơn vị mình
    const filteredUsers = useMemo(() => {
        return users.filter(u => {
            if (!u.role || u.role === null) return false;
            const email = (u.email || '').trim().toLowerCase();
            if (email === 'qlvb@nsgpc.edu.vn') return false;

            if (isChuyenVien) {
                return currentUserId ? String(u._id) === String(currentUserId) : false;
            }

            if (isBGH) {
                if (selectedDept) {
                    const deptId = u.department?._id || u.department;
                    return String(deptId) === String(selectedDept);
                }
                return true;
            } else {
                // cappho: chỉ xem được nhân viên trong phòng ban của mình
                if (!userDeptId) return false;
                const deptId = u.department?._id || u.department;
                return String(deptId) === String(userDeptId);
            }
        });
    }, [users, selectedDept, isBGH, isChuyenVien, currentUserId, userDeptId]);

    // Nếu là chuyên viên -> luôn cố định chọn chính mình
    useEffect(() => {
        if (isChuyenVien && currentUserId) {
            setSelectedUser(currentUserId);
        }
    }, [isChuyenVien, currentUserId]);

    // Tự động hủy chọn nhân viên nếu người đó không nằm trong danh sách được phép lọc (ngoại trừ chuyên viên đã cố định)
    useEffect(() => {
        if (!isChuyenVien && selectedUser && filteredUsers.length > 0) {
            const exists = filteredUsers.some(u => String(u._id) === String(selectedUser));
            if (!exists) {
                setSelectedUser(null);
            }
        }
    }, [filteredUsers, selectedUser, isChuyenVien]);

    const handleDeptChange = (value) => {
        setSelectedDept(value);
        if (value && selectedUser) {
            const belongs = filteredUsers.some(u => {
                const deptId = u.department?._id || u.department;
                return String(u._id) === String(selectedUser) && String(deptId) === String(value);
            });
            if (!belongs) setSelectedUser(null);
        }
    };

    // Fetch KPI Stats
    const fetchKpiData = useCallback(async () => {
        setLoading(true);
        try {
            const params = {};
            if (selectedQuarter) params.quarter = selectedQuarter;
            else if (selectedMonth) params.month = selectedMonth;
            if (selectedYear) params.year = selectedYear;

            if (isChuyenVien) {
                if (userDeptId) params.departmentId = userDeptId;
                if (currentUserId) params.userId = currentUserId;
            } else if (isBGH) {
                if (selectedDept) params.departmentId = selectedDept;
                if (selectedUser) params.userId = selectedUser;
            } else {
                if (userDeptId) params.departmentId = userDeptId;
                if (selectedUser) params.userId = selectedUser;
            }

            const res = await getKpiStats(params);
            if (res.success && res.data) {
                setStatsData(res.data);
            }
        } catch (err) {
            console.error("Error fetching KPI stats:", err);
        } finally {
            setLoading(false);
        }
    }, [selectedQuarter, selectedMonth, selectedYear, selectedDept, selectedUser, isBGH, isChuyenVien, currentUserId, userDeptId]);

    useEffect(() => {
        fetchKpiData();
    }, [fetchKpiData]);

    useEffect(() => {
        setTableCurrentPage(1);
    }, [selectedQuarter, selectedMonth, selectedYear, selectedDept, selectedUser, keywordSearch]);

    const summary = statsData?.summary || {
        totalTasksCount: 0,
        totalCompletedTasks: 0,
        totalInProgressTasks: 0,
        totalOnTimeTasks: 0,
        totalLateTasks: 0,
        totalOverdueTasks: 0,
        overallOnTimeRate: 0,
        overallKpiAverage: 0,
        totalUsersCount: 0
    };

    const leaderboard = statsData?.leaderboard || [];

    const displayLeaderboard = useMemo(() => {
        if (!keywordSearch.trim()) return leaderboard;
        const kw = keywordSearch.trim().toLowerCase();
        return leaderboard.filter(item => {
            const name = (item.user?.name || '').toLowerCase();
            const email = (item.user?.email || '').toLowerCase();
            const dept = (item.user?.department?.departmentName || item.user?.department || '').toLowerCase();
            return name.includes(kw) || email.includes(kw) || dept.includes(kw);
        });
    }, [leaderboard, keywordSearch]);

    // Colors
    const COLORS = {
        onTime: '#52c41a',
        late: '#faad14',
        overdue: '#ff4d4f',
        inProgress: '#1890ff'
    };

    // Chart Data
    const pieData = [
        { name: 'Đang làm', value: summary.totalInProgressTasks || 0, color: COLORS.inProgress },
        { name: 'Đúng hạn', value: summary.totalOnTimeTasks, color: COLORS.onTime },
        { name: 'Trễ hạn', value: summary.totalLateTasks, color: COLORS.late },
        { name: 'Quá hạn chưa xong', value: summary.totalOverdueTasks, color: COLORS.overdue },
    ].filter(item => item.value > 0);

    const topPerformers = leaderboard
        .filter(u => u.totalTasks > 0)
        .slice(0, 7)
        .map(u => ({
            name: u.user?.name || 'N/A',
            kpiScore: u.kpiScore,
            onTimeRate: u.onTimeRate
        }));

    // Rank Helper
    const getRankTag = (rank) => {
        switch (rank) {
            case 'A':
                return <Tag color="green" className="font-bold px-2 py-0.5 text-xs">Hạng A - Xuất sắc</Tag>;
            case 'B':
                return <Tag color="blue" className="font-bold px-2 py-0.5 text-xs">Hạng B - Tốt</Tag>;
            case 'C':
                return <Tag color="orange" className="font-bold px-2 py-0.5 text-xs">Hạng C - Đạt</Tag>;
            default:
                return <Tag color="red" className="font-bold px-2 py-0.5 text-xs">Hạng D - Chưa đạt</Tag>;
        }
    };

    // Export to Excel
    const handleExportExcel = () => {
        if (!leaderboard.length) return;

        const dataToExport = leaderboard.map((row, index) => ({
            "Hạng": index + 1,
            "Họ và tên": row.user?.name || '',
            "Email": row.user?.email || '',
            "Phòng ban": row.user?.department?.departmentName || '',
            "Chức vụ": row.user?.position?.positionName || '',
            "Tổng công việc": row.totalTasks,
            "Chủ trì": row.totalAssignedTasks,
            "Phối hợp": row.totalCollaboratedTasks,
            "Đang làm": row.inProgressTasks || 0,
            "Hoàn thành đúng hạn": row.onTimeTasks,
            "Hoàn thành trễ hạn": row.lateTasks,
            "Quá hạn chưa xong": row.overdueTasks,
            "Tỷ lệ đúng hạn (%)": `${row.onTimeRate}%`,
            "Điểm chất lượng TB": row.averageQualityScore !== null ? `${row.averageQualityScore}/100` : 'Chưa đánh giá',
            "Điểm KPI tổng kết": row.kpiScore,
            "Xếp loại": row.rank === 'A' ? 'Xuất sắc' : row.rank === 'B' ? 'Tốt' : row.rank === 'C' ? 'Đạt' : 'Chưa đạt'
        }));

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(dataToExport);

        const wscols = [
            { wch: 6 }, { wch: 25 }, { wch: 25 }, { wch: 22 }, { wch: 18 },
            { wch: 15 }, { wch: 10 }, { wch: 10 }, { wch: 20 }, { wch: 20 },
            { wch: 18 }, { wch: 18 }, { wch: 20 }, { wch: 18 }, { wch: 15 }
        ];
        ws['!cols'] = wscols;

        const sheetName = selectedMonth ? `KPI_Thang_${selectedMonth}_${selectedYear}` : `KPI_Nam_${selectedYear}`;
        XLSX.utils.book_append_sheet(wb, ws, "Bang_KPI");
        XLSX.writeFile(wb, `${sheetName}.xlsx`);
    };

    // Filter and paginate tasks inside detail Drawer
    const filteredDrawerTasks = useMemo(() => {
        if (!selectedUserDetail?.details) return [];
        let list = [...selectedUserDetail.details];

        // 1. Lọc theo trạng thái hoàn thành / tiến độ
        if (drawerStatusFilter === 'IN_PROGRESS') {
            list = list.filter(t => t.status !== 'DONE' && !t.isOverdue);
        } else if (drawerStatusFilter === 'ON_TIME') {
            list = list.filter(t => t.isOnTime);
        } else if (drawerStatusFilter === 'LATE') {
            list = list.filter(t => t.isLate);
        } else if (drawerStatusFilter === 'OVERDUE') {
            list = list.filter(t => t.isOverdue);
        }

        // 2. Tìm kiếm thông minh (không dấu, tìm theo tiêu đề, nội dung, phản hồi đánh giá)
        if (drawerKeyword.trim()) {
            const kw = removeVietnameseTones(drawerKeyword.trim());
            list = list.filter(t => {
                const titleNorm = removeVietnameseTones(t.title);
                const descNorm = removeVietnameseTones(t.description);
                const feedbackNorm = removeVietnameseTones(t.evaluation?.feedback);
                return titleNorm.includes(kw) || descNorm.includes(kw) || feedbackNorm.includes(kw);
            });
        }

        // 3. Lọc theo vai trò (Chủ trì / Phối hợp)
        if (drawerRoleFilter !== 'ALL') {
            list = list.filter(t => t.role === drawerRoleFilter);
        }

        // 4. Lọc theo mức độ ưu tiên
        if (drawerPriorityFilter !== 'ALL') {
            list = list.filter(t => t.priority === drawerPriorityFilter);
        }

        // 5. Lọc theo tình trạng chấm điểm KPI
        if (drawerEvalFilter === 'EVALUATED') {
            list = list.filter(t => t.evaluation && t.evaluation.score !== undefined);
        } else if (drawerEvalFilter === 'NOT_EVALUATED') {
            list = list.filter(t => !t.evaluation || t.evaluation.score === undefined);
        }

        // 6. Sắp xếp thông minh
        list.sort((a, b) => {
            if (drawerSortBy === 'DEADLINE_DESC') {
                return new Date(b.endDate || 0) - new Date(a.endDate || 0);
            }
            if (drawerSortBy === 'DEADLINE_ASC') {
                return new Date(a.endDate || 0) - new Date(b.endDate || 0);
            }
            if (drawerSortBy === 'SCORE_DESC') {
                return (b.combinedTaskScore || 0) - (a.combinedTaskScore || 0);
            }
            if (drawerSortBy === 'SCORE_ASC') {
                return (a.combinedTaskScore || 0) - (b.combinedTaskScore || 0);
            }
            if (drawerSortBy === 'LATE_DESC') {
                return (b.daysLate || 0) - (a.daysLate || 0);
            }
            return 0;
        });

        return list;
    }, [
        selectedUserDetail, 
        drawerStatusFilter, 
        drawerKeyword, 
        drawerRoleFilter, 
        drawerPriorityFilter, 
        drawerEvalFilter, 
        drawerSortBy
    ]);

    const paginatedDrawerTasks = useMemo(() => {
        const start = (drawerCurrentPage - 1) * drawerPageSize;
        return filteredDrawerTasks.slice(start, start + drawerPageSize);
    }, [filteredDrawerTasks, drawerCurrentPage, drawerPageSize]);

    // Table columns
    const columns = [
        {
            title: 'Hạng',
            key: 'rank_index',
            width: 70,
            align: 'center',
            render: (_, record, index) => {
                const globalIndex = displayLeaderboard.indexOf(record);
                const rankNumber = globalIndex !== -1 
                    ? globalIndex + 1 
                    : (tableCurrentPage - 1) * tablePageSize + index + 1;
                if (rankNumber === 1) return <span className="text-xl" title="Hạng 1">🥇</span>;
                if (rankNumber === 2) return <span className="text-xl" title="Hạng 2">🥈</span>;
                if (rankNumber === 3) return <span className="text-xl" title="Hạng 3">🥉</span>;
                return <span className="font-semibold text-gray-500">{rankNumber}</span>;
            }
        },
        {
            title: 'Cán bộ / Nhân viên',
            key: 'user',
            render: (_, record) => (
                <div>
                    <div className="font-semibold text-gray-800 flex items-center gap-1.5">
                        <UserOutlined className="text-blue-500" />
                        {record.user?.name || 'N/A'}
                    </div>
                    <div className="text-xs text-gray-500">
                        {record.user?.position?.positionName ? `${record.user.position.positionName} - ` : ''}
                        {record.user?.department?.departmentName || record.user?.email}
                    </div>
                </div>
            )
        },
        {
            title: 'Khối lượng việc',
            key: 'workload',
            align: 'center',
            render: (_, record) => (
                <div className="text-xs">
                    <span className="font-bold text-gray-800 text-sm">{record.totalTasks}</span> việc
                    <div className="text-gray-400 mt-0.5">
                        <span>Chính: <b>{record.totalAssignedTasks}</b></span> | <span>Phụ: <b>{record.totalCollaboratedTasks}</b></span>
                    </div>
                </div>
            )
        },
        {
            title: 'Tiến độ hoàn thành',
            key: 'progress_status',
            render: (_, record) => (
                <div className="min-w-[160px]">
                    <div className="flex flex-wrap gap-x-2 text-xs mb-1">
                        {record.inProgressTasks > 0 && <span className="text-blue-600 font-medium">{record.inProgressTasks} đang làm</span>}
                        <span className="text-green-600 font-medium">{record.onTimeTasks} đúng hạn</span>
                        {record.lateTasks > 0 && <span className="text-amber-500 font-medium">{record.lateTasks} trễ hạn</span>}
                        {record.overdueTasks > 0 && <span className="text-red-500 font-bold">{record.overdueTasks} quá hạn</span>}
                    </div>
                    <Progress 
                        percent={record.onTimeRate} 
                        size="small" 
                        status={record.overdueTasks > 0 ? 'exception' : record.onTimeRate >= 80 ? 'success' : 'normal'}
                        strokeColor={record.onTimeRate >= 80 ? '#52c41a' : record.onTimeRate >= 50 ? '#faad14' : '#ff4d4f'}
                    />
                </div>
            )
        },
        {
            title: 'Điểm chất lượng',
            key: 'quality',
            align: 'center',
            render: (_, record) => (
                <div>
                    {record.averageQualityScore !== null ? (
                        <div className="flex items-center justify-center gap-1">
                            <StarFilled className="text-yellow-400 text-sm" />
                            <span className="font-bold text-gray-700">{record.averageQualityScore}</span>
                            <span className="text-xs text-gray-400">/100</span>
                        </div>
                    ) : (
                        <span className="text-xs text-gray-400 italic">Chưa đánh giá</span>
                    )}
                </div>
            )
        },
        {
            title: 'Điểm KPI',
            key: 'kpiScore',
            align: 'center',
            sorter: (a, b) => {
                const aScore = a.kpiScore70 !== undefined ? a.kpiScore70 : a.kpiScore;
                const bScore = b.kpiScore70 !== undefined ? b.kpiScore70 : b.kpiScore;
                if (aScore !== bScore) return aScore - bScore;
                if ((a.totalBonusScore || 0) !== (b.totalBonusScore || 0)) return (a.totalBonusScore || 0) - (b.totalBonusScore || 0);
                if ((a.totalExceededTasks || 0) !== (b.totalExceededTasks || 0)) return (a.totalExceededTasks || 0) - (b.totalExceededTasks || 0);
                if ((a.valueB || 0) !== (b.valueB || 0)) return (a.valueB || 0) - (b.valueB || 0);
                return (a.totalTasks || 0) - (b.totalTasks || 0);
            },
            defaultSortOrder: 'descend',
            render: (_, record) => {
                const score70 = record.kpiScore70 !== undefined ? record.kpiScore70 : Number(((record.kpiScore * 70) / 100).toFixed(1));
                const score100 = record.kpiScore100 !== undefined ? record.kpiScore100 : record.kpiScore;
                return (
                    <div className="flex flex-col items-center">
                        <span className={`text-base font-bold ${
                            score70 >= 63 ? 'text-green-600' :
                            score70 >= 52.5 ? 'text-blue-600' :
                            score70 >= 35 ? 'text-orange-500' : 'text-red-500'
                        }`}>
                            {score70} <span className="text-xs font-normal text-gray-500">/ 70đ</span>
                        </span>
                        <span className="text-[11px] text-gray-400 font-medium">
                            ({score100}%)
                        </span>
                    </div>
                );
            }
        },
        {
            title: 'Khen thưởng',
            key: 'bonus',
            align: 'center',
            render: (_, record) => (
                <div className="text-xs space-y-1">
                    {record.totalExceededTasks > 0 ? (
                        <div>
                            <Tag color="purple" className="mr-0 font-medium text-[11px]">
                                {record.totalExceededTasks} việc vượt YC
                            </Tag>
                        </div>
                    ) : null}
                    {record.totalBonusScore > 0 ? (
                        <div>
                            <Tag color="gold" className="mr-0 font-medium text-[11px]">
                                +{record.totalBonusScore}đ thưởng
                            </Tag>
                        </div>
                    ) : null}
                    {!record.totalExceededTasks && !record.totalBonusScore && (
                        <span className="text-gray-300">-</span>
                    )}
                </div>
            )
        },
        {
            title: 'Xếp loại',
            key: 'rank',
            align: 'center',
            render: (_, record) => getRankTag(record.rank)
        },
        {
            title: 'Thao tác',
            key: 'action',
            align: 'center',
            fixed: 'right',
            width: 140,
            render: (_, record) => (
                <Space size={2}>
                    <Tooltip title="Xem chi tiết công việc">
                        <Button 
                            type="link" 
                            size="small" 
                            icon={<EyeOutlined />}
                            className="inline-flex items-center justify-center max-sm:!p-1 text-blue-600 hover:text-blue-800"
                            onClick={() => {
                                setSelectedUserDetail(record);
                                resetDrawerFilters();
                                setIsDrawerOpen(true);
                            }}
                        >
                            <span className="hidden sm:inline">Chi tiết</span>
                        </Button>
                    </Tooltip>
                    <Tooltip title="Xuất Phiếu đánh giá, xếp loại chất lượng viên chức (NĐ 90/2020)">
                        <Button 
                            type="link" 
                            size="small" 
                            icon={<FileTextOutlined />}
                            className="inline-flex items-center justify-center max-sm:!p-1 text-indigo-600 hover:text-indigo-800"
                            onClick={() => {
                                setOfficerEvalTarget(record);
                                setIsOfficerEvalModalVisible(true);
                            }}
                        >
                            <span className="hidden sm:inline">Phiếu ĐG</span>
                        </Button>
                    </Tooltip>
                </Space>
            )
        }
    ];

    return (
        <div className="bg-gray-50 min-h-screen p-4 sm:p-6 space-y-6">
            {/* Header */}
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <Title level={3} className="!mb-1 flex items-center gap-2 text-gray-800">
                        <TrophyOutlined className="text-amber-500 text-2xl" />
                        {isChuyenVien ? 'Đánh giá & KPI Cá nhân' : 'Báo cáo & Đánh giá KPI Công việc'}
                    </Title>
                    <Text type="secondary" className="text-sm">
                        {isChuyenVien 
                            ? 'Theo dõi tiến độ, tỷ lệ hoàn thành đúng hạn và điểm đánh giá chất lượng công việc cá nhân.'
                            : 'Theo dõi tỷ lệ đúng hạn, điểm chất lượng nghiệm thu và xếp hạng hiệu suất công việc theo định kỳ.'}
                    </Text>
                </div>
                <Space wrap>
                    <Button 
                        icon={<PrinterOutlined />} 
                        onClick={() => navigate('/schedule/report')}
                        style={{ borderColor: '#4f46e5', color: '#4f46e5', backgroundColor: '#eef2ff' }}
                    >
                        In báo cáo
                    </Button>
                    <Button 
                        icon={<FileExcelOutlined />} 
                        onClick={() => navigate('/schedule/report?type=IPCV')}
                        style={{ borderColor: '#db2777', color: '#db2777', backgroundColor: '#fdf2f8' }}
                    >
                        iCPV
                    </Button>
                    <Button 
                        icon={<ReloadOutlined />} 
                        onClick={fetchKpiData} 
                        loading={loading}
                    >
                        Làm mới
                    </Button>
                    <Button 
                        type="primary" 
                        icon={<ExportOutlined />} 
                        onClick={handleExportExcel}
                        style={{ backgroundColor: '#52c41a', borderColor: '#52c41a' }}
                        disabled={!leaderboard.length}
                    >
                        Xuất Excel
                    </Button>
                </Space>
            </div>

            {/* Filter Bar */}
            <Card className="shadow-sm rounded-xl border border-gray-100" bodyStyle={{ padding: '16px' }}>
                <Row gutter={[16, 16]} align="middle">
                    <Col xs={24} sm={12} md={4} lg={3}>
                        <div className="text-xs text-gray-500 mb-1 font-medium">Quý</div>
                        <Select 
                            value={selectedQuarter} 
                            onChange={(val) => {
                                setSelectedQuarter(val);
                                if (val) setSelectedMonth(null);
                            }} 
                            style={{ width: '100%' }}
                            allowClear
                            placeholder="Chọn quý"
                        >
                            <Option value={1}>Quý I</Option>
                            <Option value={2}>Quý II</Option>
                            <Option value={3}>Quý III</Option>
                            <Option value={4}>Quý IV</Option>
                        </Select>
                    </Col>
                    <Col xs={24} sm={12} md={4} lg={3}>
                        <div className="text-xs text-gray-500 mb-1 font-medium">Tháng</div>
                        <Select 
                            value={selectedMonth} 
                            onChange={(val) => {
                                setSelectedMonth(val);
                                if (val) setSelectedQuarter(null);
                            }} 
                            style={{ width: '100%' }}
                            allowClear
                            placeholder="Cả năm"
                        >
                            {[...Array(12)].map((_, i) => (
                                <Option key={i + 1} value={i + 1}>{`Tháng ${i + 1}`}</Option>
                            ))}
                        </Select>
                    </Col>
                    <Col xs={24} sm={12} md={4} lg={4}>
                        <div className="text-xs text-gray-500 mb-1 font-medium">Năm</div>
                        <DatePicker 
                            picker="year" 
                            value={selectedYear ? dayjs(`${selectedYear}-01-01`) : null} 
                            onChange={(date) => {
                                if (date) setSelectedYear(date.year());
                            }} 
                            placeholder="Nhập hoặc chọn năm"
                            style={{ width: '100%' }}
                            format="YYYY"
                            allowClear={false}
                        />
                    </Col>
                    <Col xs={24} sm={12} md={6} lg={6}>
                        <div className="text-xs text-gray-500 mb-1 font-medium">Phòng ban</div>
                        <Select 
                            value={selectedDept} 
                            onChange={handleDeptChange} 
                            allowClear={isBGH} 
                            disabled={!isBGH}
                            placeholder={isBGH ? "Tất cả phòng ban" : "Phòng ban của tôi"}
                            style={{ width: '100%' }}
                            showSearch
                            optionFilterProp="children"
                        >
                            {(isBGH ? departments : departments.filter(d => String(d._id) === String(userDeptId))).map(d => (
                                <Option key={d._id} value={d._id}>{d.departmentName}</Option>
                            ))}
                        </Select>
                    </Col>
                    <Col xs={24} sm={12} md={6} lg={6}>
                        <div className="text-xs text-gray-500 mb-1 font-medium">Nhân viên</div>
                        <Select 
                            value={selectedUser} 
                            onChange={setSelectedUser} 
                            allowClear={!isChuyenVien} 
                            disabled={isChuyenVien}
                            placeholder={isBGH ? "Tất cả nhân viên" : isChuyenVien ? "Chỉ xem cá nhân" : "Tất cả nhân viên đơn vị"}
                            style={{ width: '100%' }}
                            showSearch
                            optionFilterProp="children"
                        >
                            {filteredUsers.map(u => (
                                <Option key={u._id} value={u._id}>{u.name}</Option>
                            ))}
                        </Select>
                    </Col>
                </Row>
            </Card>

            {/* Statistics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                <Card bordered={false} className="shadow-sm rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white">
                    <Statistic 
                        title={<span className="text-blue-700 font-semibold text-sm flex items-center gap-1.5"><TrophyOutlined /> {isChuyenVien ? 'Điểm KPI cá nhân' : 'KPI Trung bình toàn đơn vị'}</span>}
                        value={summary.overallKpiAverage}
                        suffix={<span className="text-sm font-normal text-gray-500">/ 100</span>}
                        valueStyle={{ color: '#1890ff', fontWeight: 'bold', fontSize: '26px' }}
                    />
                    <div className="mt-2 text-xs text-gray-500">
                        {isChuyenVien ? (
                            <span>Xếp loại: <b>{leaderboard[0]?.rank ? `Hạng ${leaderboard[0].rank}` : 'N/A'}</b></span>
                        ) : (
                            <span>Tính trên <b>{summary.totalUsersCount}</b> cán bộ, nhân viên</span>
                        )}
                    </div>
                </Card>
                <Card bordered={false} className="shadow-sm rounded-xl border border-sky-100 bg-gradient-to-br from-sky-50 to-white">
                    <Statistic 
                        title={<span className="text-sky-700 font-semibold text-sm flex items-center gap-1.5"><SyncOutlined /> Đang làm</span>}
                        value={summary.totalInProgressTasks || 0}
                        valueStyle={{ color: '#0284c7', fontWeight: 'bold', fontSize: '26px' }}
                    />
                    <div className="mt-2 text-xs text-gray-500">
                        Công việc đang triển khai trong hạn
                    </div>
                </Card>
                <Card bordered={false} className="shadow-sm rounded-xl border border-green-100 bg-gradient-to-br from-green-50 to-white">
                    <Statistic 
                        title={<span className="text-green-700 font-semibold text-sm flex items-center gap-1.5"><CheckCircleOutlined /> Tỷ lệ đúng hạn</span>}
                        value={summary.overallOnTimeRate}
                        suffix="%"
                        valueStyle={{ color: '#52c41a', fontWeight: 'bold', fontSize: '26px' }}
                    />
                    <div className="mt-2 text-xs text-gray-500">
                        <b>{summary.totalOnTimeTasks}</b> / {summary.totalCompletedTasks} việc hoàn thành đúng hạn
                    </div>
                </Card>
                <Card bordered={false} className="shadow-sm rounded-xl border border-amber-100 bg-gradient-to-br from-amber-50 to-white">
                    <Statistic 
                        title={<span className="text-amber-700 font-semibold text-sm flex items-center gap-1.5"><ClockCircleOutlined /> Hoàn thành trễ hạn</span>}
                        value={summary.totalLateTasks}
                        valueStyle={{ color: '#faad14', fontWeight: 'bold', fontSize: '26px' }}
                    />
                    <div className="mt-2 text-xs text-gray-500">
                        Đã hoàn thành nhưng trễ so với hạn định
                    </div>
                </Card>
                <Card bordered={false} className="shadow-sm rounded-xl border border-red-100 bg-gradient-to-br from-red-50 to-white">
                    <Statistic 
                        title={<span className="text-red-700 font-semibold text-sm flex items-center gap-1.5"><ExclamationCircleOutlined /> Quá hạn chưa xong</span>}
                        value={summary.totalOverdueTasks}
                        valueStyle={{ color: '#ff4d4f', fontWeight: 'bold', fontSize: '26px' }}
                    />
                    <div className="mt-2 text-xs text-red-500 font-medium">
                        Cần đôn đốc xử lý gấp
                    </div>
                </Card>
            </div>

            {/* Charts Section */}
            <Row gutter={[16, 16]}>
                <Col xs={24} lg={isChuyenVien ? 24 : 10}>
                    <Card title={isChuyenVien ? "Phân bổ Tiến độ Công việc Cá nhân" : "Phân bổ Tiến độ Công việc"} className="shadow-sm rounded-xl border border-gray-100 h-full">
                        {pieData.length > 0 ? (
                            <div style={{ height: 260 }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={pieData}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={55}
                                            outerRadius={85}
                                            paddingAngle={4}
                                            dataKey="value"
                                            label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                                        >
                                            {pieData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.color} />
                                            ))}
                                        </Pie>
                                        <RechartsTooltip />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        ) : (
                            <div className="py-12"><Empty description="Chưa có dữ liệu phân bổ" /></div>
                        )}
                    </Card>
                </Col>
                {!isChuyenVien && (
                    <Col xs={24} lg={14}>
                        <Card title="Top Nhân viên có Điểm KPI cao nhất" className="shadow-sm rounded-xl border border-gray-100 h-full">
                            {topPerformers.length > 0 ? (
                                <div style={{ height: 260 }}>
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={topPerformers} margin={{ top: 10, right: 20, left: -10, bottom: 20 }}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                            <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" />
                                            <YAxis domain={[0, 100]} />
                                            <RechartsTooltip />
                                            <Bar dataKey="kpiScore" name="Điểm KPI" fill="#1890ff" radius={[4, 4, 0, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            ) : (
                                <div className="py-12"><Empty description="Chưa có dữ liệu xếp hạng" /></div>
                            )}
                        </Card>
                    </Col>
                )}
            </Row>

            {/* Leaderboard Table */}
            <Card 
                title={
                    <div className="flex items-center gap-2">
                        <FireOutlined className="text-orange-500" />
                        <span>{isChuyenVien ? 'Thông Tin Đánh Giá KPI Cá Nhân' : 'Bảng Xếp Hạng & Đánh Giá Hiệu Suất Nhân Viên'}</span>
                    </div>
                } 
                extra={!isChuyenVien && (
                    <Input
                        prefix={<SearchOutlined className="text-gray-400" />}
                        placeholder="Tìm theo tên nhân viên, email..."
                        allowClear
                        value={keywordSearch}
                        onChange={(e) => setKeywordSearch(e.target.value)}
                        style={{ width: 260 }}
                    />
                )}
                className="shadow-sm rounded-xl border border-gray-100"
            >
                <Spin spinning={loading}>
                    <Table 
                        columns={columns} 
                        dataSource={displayLeaderboard} 
                        rowKey={(record) => record.user?._id || Math.random()}
                        onRow={(record) => ({
                            onClick: (e) => {
                                if (e.target.closest('button, a, input, .ant-checkbox-wrapper, .ant-popconfirm, .ant-dropdown, .ant-switch')) return;
                                setSelectedUserDetail(record);
                                resetDrawerFilters();
                                setIsDrawerOpen(true);
                            },
                            className: "cursor-pointer hover:bg-blue-50/40 transition-colors"
                        })}
                        pagination={isChuyenVien ? false : { 
                            current: tableCurrentPage,
                            pageSize: tablePageSize,
                            onChange: (p, ps) => {
                                setTableCurrentPage(p);
                                setTablePageSize(ps);
                            },
                            showLessItems: true, 
                            showTotal: (total) => `Tổng ${total} nhân viên` 
                        }}
                        scroll={{ x: 'max-content' }}
                    />
                </Spin>
            </Card>

            {/* Detail Drawer for Selected User */}
            <Drawer
                title={
                    <div>
                        <div className="text-base font-bold text-gray-800 flex items-center gap-2">
                            <UserOutlined className="text-blue-600" />
                            <span>Chi tiết KPI: {selectedUserDetail?.user?.name}</span>
                        </div>
                        <div className="text-xs text-gray-500 font-normal mt-0.5 flex items-center gap-2 flex-wrap">
                            <span>
                                Điểm KPI: <b className="text-blue-600 text-sm">
                                    {selectedUserDetail?.kpiScore70 !== undefined 
                                        ? selectedUserDetail.kpiScore70 
                                        : Number(((selectedUserDetail?.kpiScore * 70) / 100).toFixed(1))} / 70đ
                                </b>
                                <span className="text-gray-400 ml-1">
                                    ({selectedUserDetail?.kpiScore100 !== undefined ? selectedUserDetail.kpiScore100 : selectedUserDetail?.kpiScore}%)
                                </span>
                            </span>
                            <span>|</span>
                            <span>Xếp loại: {getRankTag(selectedUserDetail?.rank)}</span>
                        </div>
                    </div>
                }
                width={720}
                open={isDrawerOpen}
                onClose={() => setIsDrawerOpen(false)}
            >
                {selectedUserDetail && (
                    <div className="space-y-4">
                        {/* Khối tổng kết KPI theo chuẩn Phụ lục 4 */}
                        <div className="p-3 bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-slate-50 rounded-xl border border-blue-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-4 flex-wrap">
                                <div>
                                    <span className="text-gray-500 block text-[11px]">Tổng điểm quy đổi tối đa (Giá trị A)</span>
                                    <span className="font-bold text-gray-800 text-sm">{selectedUserDetail.valueA ?? selectedUserDetail.totalMaxPossibleScore ?? 0}đ</span>
                                </div>
                                <div className="border-l border-gray-300 pl-4">
                                    <span className="text-gray-500 block text-[11px]">Tổng điểm quy đổi thực tế (Giá trị B)</span>
                                    <span className="font-bold text-blue-700 text-sm">{selectedUserDetail.valueB ?? selectedUserDetail.totalActualScore ?? 0}đ</span>
                                </div>
                                <div className="border-l border-gray-300 pl-4">
                                    <span className="text-gray-500 block text-[11px]">Điểm KPI = (B/A) × 70đ</span>
                                    <span className="font-extrabold text-emerald-600 text-sm">
                                        {selectedUserDetail.kpiScore70 !== undefined ? selectedUserDetail.kpiScore70 : Number(((selectedUserDetail.kpiScore * 70) / 100).toFixed(1))} / 70đ
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {selectedUserDetail.totalExceededTasks > 0 && (
                                    <Tag color="purple" className="m-0 font-medium text-[11px]">
                                        {selectedUserDetail.totalExceededTasks} việc vượt YC (X)
                                    </Tag>
                                )}
                                {selectedUserDetail.totalBonusScore > 0 && (
                                    <Tag color="gold" className="m-0 font-medium text-[11px]">
                                        +{selectedUserDetail.totalBonusScore}đ thưởng
                                    </Tag>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            <div 
                                onClick={() => { setDrawerStatusFilter('ALL'); setDrawerCurrentPage(1); }}
                                className={`p-2.5 rounded-lg text-center cursor-pointer transition-all border ${drawerStatusFilter === 'ALL' ? 'border-gray-800 bg-gray-100 shadow-sm ring-2 ring-gray-400 font-semibold' : 'border-gray-200 bg-gray-50 hover:bg-gray-100'}`}
                                title="Bấm để xem tất cả công việc"
                            >
                                <div className="text-xs text-gray-500">Tổng công việc</div>
                                <div className="text-base font-bold text-gray-800">{selectedUserDetail.totalTasks}</div>
                            </div>
                            <div 
                                onClick={() => { setDrawerStatusFilter(prev => prev === 'IN_PROGRESS' ? 'ALL' : 'IN_PROGRESS'); setDrawerCurrentPage(1); }}
                                className={`p-2.5 rounded-lg text-center cursor-pointer transition-all border ${drawerStatusFilter === 'IN_PROGRESS' ? 'border-sky-600 bg-sky-100 shadow-sm ring-2 ring-sky-400 font-semibold' : 'border-sky-100 bg-sky-50 hover:bg-sky-100'}`}
                                title="Bấm để lọc công việc đang làm"
                            >
                                <div className="text-xs text-sky-600 font-medium">Đang làm</div>
                                <div className="text-base font-bold text-sky-700">{selectedUserDetail.inProgressTasks || 0}</div>
                            </div>
                            <div 
                                onClick={() => { setDrawerStatusFilter(prev => prev === 'ON_TIME' ? 'ALL' : 'ON_TIME'); setDrawerCurrentPage(1); }}
                                className={`p-2.5 rounded-lg text-center cursor-pointer transition-all border ${drawerStatusFilter === 'ON_TIME' ? 'border-green-600 bg-green-100 shadow-sm ring-2 ring-green-400 font-semibold' : 'border-green-100 bg-green-50 hover:bg-green-100'}`}
                                title="Bấm để lọc công việc đúng hạn"
                            >
                                <div className="text-xs text-green-600 font-medium">Đúng hạn</div>
                                <div className="text-base font-bold text-green-700">{selectedUserDetail.onTimeTasks}</div>
                            </div>
                            <div 
                                onClick={() => { setDrawerStatusFilter(prev => prev === 'LATE' ? 'ALL' : 'LATE'); setDrawerCurrentPage(1); }}
                                className={`p-2.5 rounded-lg text-center cursor-pointer transition-all border ${drawerStatusFilter === 'LATE' ? 'border-amber-600 bg-amber-100 shadow-sm ring-2 ring-amber-400 font-semibold' : 'border-amber-100 bg-amber-50 hover:bg-amber-100'}`}
                                title="Bấm để lọc công việc trễ hạn"
                            >
                                <div className="text-xs text-amber-600 font-medium">Trễ hạn</div>
                                <div className="text-base font-bold text-amber-700">{selectedUserDetail.lateTasks}</div>
                            </div>
                            <div 
                                onClick={() => { setDrawerStatusFilter(prev => prev === 'OVERDUE' ? 'ALL' : 'OVERDUE'); setDrawerCurrentPage(1); }}
                                className={`p-2.5 rounded-lg text-center cursor-pointer transition-all border ${drawerStatusFilter === 'OVERDUE' ? 'border-red-600 bg-red-100 shadow-sm ring-2 ring-red-400 font-semibold' : 'border-red-100 bg-red-50 hover:bg-red-100'}`}
                                title="Bấm để lọc công việc quá hạn"
                            >
                                <div className="text-xs text-red-600 font-medium">Quá hạn</div>
                                <div className="text-base font-bold text-red-700">{selectedUserDetail.overdueTasks}</div>
                            </div>
                        </div>

                        {/* Thanh tìm kiếm thông minh & bộ lọc nâng cao */}
                        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2.5">
                            {/* Ô tìm kiếm thông minh */}
                            <div className="flex flex-col sm:flex-row gap-2 items-center">
                                <Input
                                    prefix={<SearchOutlined className="text-gray-400 mr-1" />}
                                    placeholder="Tìm nhanh tên công việc, nội dung, nhận xét đánh giá..."
                                    value={drawerKeyword}
                                    onChange={(e) => {
                                        setDrawerKeyword(e.target.value);
                                        setDrawerCurrentPage(1);
                                    }}
                                    allowClear
                                    className="flex-1 rounded-lg"
                                />
                                {hasActiveDrawerFilters && (
                                    <Button 
                                        onClick={resetDrawerFilters} 
                                        icon={<ClearOutlined />}
                                        size="middle"
                                        danger
                                        className="shrink-0 text-xs flex items-center"
                                    >
                                        Đặt lại bộ lọc
                                    </Button>
                                )}
                            </div>

                            {/* Các bộ lọc thông minh liên quan */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-slate-200/70">
                                {/* Vai trò */}
                                <div>
                                    <div className="text-[11px] text-gray-500 mb-0.5 font-medium flex items-center gap-1">
                                        <UserOutlined /> Vai trò
                                    </div>
                                    <Select
                                        value={drawerRoleFilter}
                                        onChange={(v) => { setDrawerRoleFilter(v); setDrawerCurrentPage(1); }}
                                        style={{ width: '100%' }}
                                        size="small"
                                    >
                                        <Option value="ALL">Tất cả vai trò</Option>
                                        <Option value="assignee">Chủ trì</Option>
                                        <Option value="collaborator">Phối hợp</Option>
                                    </Select>
                                </div>

                                {/* Mức độ ưu tiên */}
                                <div>
                                    <div className="text-[11px] text-gray-500 mb-0.5 font-medium flex items-center gap-1">
                                        <FilterOutlined /> Mức độ ưu tiên
                                    </div>
                                    <Select
                                        value={drawerPriorityFilter}
                                        onChange={(v) => { setDrawerPriorityFilter(v); setDrawerCurrentPage(1); }}
                                        style={{ width: '100%' }}
                                        size="small"
                                    >
                                        <Option value="ALL">Tất cả mức độ</Option>
                                        <Option value="NORMAL">Bình thường</Option>
                                        <Option value="URGENT">Khẩn</Option>
                                        <Option value="FLASH">Thượng khẩn</Option>
                                    </Select>
                                </div>

                                {/* Đánh giá KPI */}
                                <div>
                                    <div className="text-[11px] text-gray-500 mb-0.5 font-medium flex items-center gap-1">
                                        <StarFilled className="text-amber-500 text-[10px]" /> Đánh giá KPI
                                    </div>
                                    <Select
                                        value={drawerEvalFilter}
                                        onChange={(v) => { setDrawerEvalFilter(v); setDrawerCurrentPage(1); }}
                                        style={{ width: '100%' }}
                                        size="small"
                                    >
                                        <Option value="ALL">Tất cả đánh giá</Option>
                                        <Option value="EVALUATED">Đã chấm điểm</Option>
                                        <Option value="NOT_EVALUATED">Chưa chấm điểm</Option>
                                    </Select>
                                </div>

                                {/* Sắp xếp thông minh */}
                                <div>
                                    <div className="text-[11px] text-gray-500 mb-0.5 font-medium flex items-center gap-1">
                                        <SortAscendingOutlined /> Sắp xếp theo
                                    </div>
                                    <Select
                                        value={drawerSortBy}
                                        onChange={(v) => { setDrawerSortBy(v); setDrawerCurrentPage(1); }}
                                        style={{ width: '100%' }}
                                        size="small"
                                    >
                                        <Option value="DEADLINE_DESC">Hạn: Mới nhất</Option>
                                        <Option value="DEADLINE_ASC">Hạn: Cũ nhất</Option>
                                        <Option value="SCORE_DESC">Điểm: Cao → Thấp</Option>
                                        <Option value="SCORE_ASC">Điểm: Thấp → Cao</Option>
                                        <Option value="LATE_DESC">Trễ hạn: Nhiều nhất</Option>
                                    </Select>
                                </div>
                            </div>
                        </div>

                        {/* Tiêu đề & Tag bộ lọc đang áp dụng */}
                        <div className="flex justify-between items-center flex-wrap gap-2 pt-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-gray-800 text-sm">
                                    Danh sách công việc
                                </span>
                                <span className="text-xs text-gray-500 font-normal">
                                    (Hiển thị <b>{filteredDrawerTasks.length}</b> / {selectedUserDetail.totalTasks})
                                </span>
                                {drawerStatusFilter !== 'ALL' && (
                                    <Tag color="blue" closable onClose={() => { setDrawerStatusFilter('ALL'); setDrawerCurrentPage(1); }}>
                                        Trạng thái: {
                                            drawerStatusFilter === 'IN_PROGRESS' ? 'Đang làm' :
                                            drawerStatusFilter === 'ON_TIME' ? 'Đúng hạn' :
                                            drawerStatusFilter === 'LATE' ? 'Trễ hạn' : 'Quá hạn'
                                        }
                                    </Tag>
                                )}
                                {drawerRoleFilter !== 'ALL' && (
                                    <Tag color="cyan" closable onClose={() => { setDrawerRoleFilter('ALL'); setDrawerCurrentPage(1); }}>
                                        Vai trò: {drawerRoleFilter === 'assignee' ? 'Chủ trì' : 'Phối hợp'}
                                    </Tag>
                                )}
                                {drawerPriorityFilter !== 'ALL' && (
                                    <Tag color="orange" closable onClose={() => { setDrawerPriorityFilter('ALL'); setDrawerCurrentPage(1); }}>
                                        Mức độ: {drawerPriorityFilter}
                                    </Tag>
                                )}
                                {drawerEvalFilter !== 'ALL' && (
                                    <Tag color="purple" closable onClose={() => { setDrawerEvalFilter('ALL'); setDrawerCurrentPage(1); }}>
                                        {drawerEvalFilter === 'EVALUATED' ? 'Đã chấm điểm' : 'Chưa chấm điểm'}
                                    </Tag>
                                )}
                                {drawerKeyword.trim() && (
                                    <Tag color="gold" closable onClose={() => { setDrawerKeyword(''); setDrawerCurrentPage(1); }}>
                                        Từ khóa: "{drawerKeyword}"
                                    </Tag>
                                )}
                            </div>
                            {hasActiveDrawerFilters && (
                                <Button size="small" type="link" onClick={resetDrawerFilters} className="!p-0 text-blue-600 text-xs">
                                    Xem tất cả ({selectedUserDetail.totalTasks})
                                </Button>
                            )}
                        </div>

                        {filteredDrawerTasks.length > 0 ? (
                            <>
                                <div className="space-y-3">
                                    {paginatedDrawerTasks.map((task, idx) => (
                                        <div key={idx} className="p-3 bg-white border border-gray-200 rounded-lg shadow-sm hover:border-blue-300 transition-colors">
                                            <div className="flex justify-between items-start gap-2">
                                                <span className="font-semibold text-gray-800 text-sm">{task.title}</span>
                                                <Tag color={task.role === 'assignee' ? 'blue' : 'cyan'}>
                                                    {task.role === 'assignee' ? 'Chủ trì' : 'Phối hợp'}
                                                </Tag>
                                            </div>
                                            {task.description && (
                                                <div className="text-xs text-gray-600 mt-1 bg-gray-50 p-1.5 rounded border border-gray-100 line-clamp-2">
                                                    {task.description}
                                                </div>
                                            )}
                                            {task.subtaskInfo && (
                                                <div className="mt-1.5 px-2.5 py-1 bg-blue-50/90 border border-blue-200 rounded text-xs text-blue-900 space-y-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span>📌 Việc con đảm nhiệm: <b>{task.subtaskInfo.title}</b></span>
                                                        <Tag color={task.subtaskInfo.status === 'DONE' ? 'green' : task.subtaskInfo.status === 'IN_PROGRESS' ? 'blue' : 'default'} className="mr-0 text-[10px] font-semibold">
                                                            {task.subtaskInfo.status === 'DONE' ? 'Đã hoàn thành' : task.subtaskInfo.status === 'IN_PROGRESS' ? 'Đang làm' : 'Chưa làm'}
                                                        </Tag>
                                                    </div>
                                                    {task.subtaskInfo.resultReport && (
                                                        <div className="text-[11px] text-emerald-800 bg-white/80 px-2 py-0.5 rounded border border-blue-100">
                                                            <b>Báo cáo KQ:</b> {task.subtaskInfo.resultReport}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                            <div className="text-xs text-gray-500 mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                                                <span>Hạn: <b>{formatTaskDeadline(task.endDate)}</b></span>
                                                {task.completedAt && <span>Hoàn thành: <b>{dayjs(task.completedAt).format('DD/MM/YYYY HH:mm')}</b></span>}
                                                <span>Mức độ: <Tag size="small" color={task.priority === 'FLASH' ? 'red' : task.priority === 'URGENT' ? 'orange' : 'default'}>{task.priority}</Tag></span>
                                            </div>
                                            <div className="mt-2 flex flex-wrap items-center justify-between border-t border-gray-100 pt-2 text-xs">
                                                 <div className="flex items-center gap-1.5 flex-wrap">
                                                     {task.isOnTime && <Tag color="green">Đúng hạn (Tiến độ: 100%)</Tag>}
                                                     {task.isLate && <Tag color="orange">Trễ {task.daysLate} ngày (Tiến độ: {task.progressRate ?? task.progressScore}%)</Tag>}
                                                     {task.isOverdue && <Tag color="red">Quá hạn {task.daysLate} ngày (Tiến độ: {task.progressRate ?? task.progressScore ?? 0}%)</Tag>}
                                                     {task.status !== 'DONE' && !task.isOverdue && <Tag color="blue">Đang làm</Tag>}
                                                     {task.isExceeded && <Tag color="purple">Vượt YC (X)</Tag>}
                                                     {task.bonusScore > 0 && <Tag color="gold">+{task.bonusScore}đ thưởng</Tag>}
                                                     {task.subtasks && task.subtasks.length > 0 && (() => {
                                                         const doneCount = task.subtasks.filter(s => s.status === 'DONE').length;
                                                         const totalCount = task.subtasks.length;
                                                         const pct = Math.round((doneCount / totalCount) * 100);
                                                         return (
                                                             <Tag color={pct === 100 ? 'green' : 'blue'} className="text-[11px]">
                                                                 Việc con: {doneCount}/{totalCount} ({pct}%)
                                                             </Tag>
                                                         );
                                                     })()}
                                                 </div>
                                                 <div className="flex items-center gap-3 flex-wrap">
                                                     <div className="text-gray-500">
                                                         Tiến độ: <b className="text-blue-600">{task.progressRate ?? task.progressScore ?? 0}%</b>
                                                     </div>
                                                     <div className="text-gray-500">
                                                         Chất lượng: <b className="text-amber-600">
                                                             {task.evaluation?.qualityRate !== undefined && task.evaluation?.qualityRate !== null 
                                                                 ? `${task.evaluation.qualityRate}%` 
                                                                 : (task.evaluation?.score !== undefined && task.evaluation?.score !== null 
                                                                     ? `${task.evaluation.score}đ` 
                                                                     : (task.qualityRate !== undefined && task.qualityRate !== null 
                                                                         ? `${task.qualityRate}%` 
                                                                         : 'Chưa chấm'))}
                                                         </b>
                                                     </div>
                                                     <div className="font-semibold text-gray-700">
                                                         Quy đổi thực tế (Cột 9): <span className="text-blue-700 font-bold">
                                                             {task.actualScore !== null && task.actualScore !== undefined 
                                                                 ? `${task.actualScore} / ${task.maxPossibleScore || (task.baseScore || (task.taskType === 'URGENT' ? 12 : 10))}đ` 
                                                                 : (task.isPendingWithinDeadline ? 'Đang làm' : `${task.combinedTaskScore || 0}%`)}
                                                         </span>
                                                     </div>
                                                 </div>
                                            </div>

                                             {/* Sản phẩm / Kết quả đầu ra (Phụ lục 3) */}
                                             {task.outputResult && (
                                                 <div className="mt-2 text-xs text-emerald-800 bg-emerald-50/70 p-2 rounded border border-emerald-200">
                                                     <span className="font-semibold text-emerald-900">🎯 Kết quả đầu ra / Sản phẩm: </span>
                                                     <span>{task.outputResult}</span>
                                                 </div>
                                             )}

                                             {/* Tệp đính kèm / Minh chứng công việc */}
                                             {Array.isArray(task.files) && task.files.length > 0 && (
                                                 <div className="mt-2 p-2 bg-slate-50 border border-slate-200 rounded-lg">
                                                     <div className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                                                         <PaperClipOutlined className="text-blue-500" />
                                                         <span>Tệp đính kèm / Minh chứng ({task.files.length}):</span>
                                                     </div>
                                                     <div className="space-y-1">
                                                         {task.files.map((file, fIdx) => (
                                                             <div key={file.fileId || fIdx} className="flex items-center justify-between p-1.5 bg-white rounded border border-slate-200 hover:border-blue-300 text-xs">
                                                                 <div className="flex items-center gap-1.5 overflow-hidden mr-2">
                                                                     <FileTextOutlined className="text-blue-600 shrink-0" />
                                                                     <span className="truncate text-slate-700 font-medium" title={file.fileName}>{file.fileName}</span>
                                                                 </div>
                                                                 <Space size={2} className="shrink-0">
                                                                     <Button
                                                                         size="small"
                                                                         type="link"
                                                                         icon={<EyeOutlined />}
                                                                         onClick={() => window.open(file.fileUrl || `https://drive.google.com/file/d/${file.fileId}/view`, '_blank')}
                                                                         className="!px-1.5 text-xs text-blue-600 hover:text-blue-800"
                                                                     >
                                                                         Xem
                                                                     </Button>
                                                                     <Button
                                                                         size="small"
                                                                         type="link"
                                                                         icon={<DownloadOutlined />}
                                                                         onClick={() => {
                                                                             const link = document.createElement('a');
                                                                             link.href = file.fileUrl || `https://drive.google.com/uc?export=download&id=${file.fileId}`;
                                                                             link.setAttribute('download', '');
                                                                             document.body.appendChild(link);
                                                                             link.click();
                                                                             document.body.removeChild(link);
                                                                         }}
                                                                         className="!px-1.5 text-xs text-slate-600 hover:text-slate-800"
                                                                     >
                                                                         Tải
                                                                     </Button>
                                                                 </Space>
                                                             </div>
                                                         ))}
                                                     </div>
                                                 </div>
                                             )}

                                             <div className="mt-2 flex items-center justify-between flex-wrap gap-1">
                                                <div className="text-xs text-gray-500">
                                                    {task.evaluation?.feedback ? (
                                                        <span className="italic bg-yellow-50 px-2 py-0.5 rounded border border-yellow-200 text-gray-700">
                                                            💬 "{task.evaluation.feedback}"
                                                        </span>
                                                    ) : null}
                                                </div>
                                                <div className="flex items-center gap-1.5 ml-auto">
                                                    {Array.isArray(task.history) && task.history.some(h => h.action === 'Đánh giá KPI' || (h.details && h.details.includes('Đánh giá KPI'))) && (
                                                        <Button
                                                            size="small"
                                                            type="text"
                                                            icon={<HistoryOutlined className="text-blue-500" />}
                                                            onClick={() => setExpandedHistoryTaskId(prev => prev === (task.subtaskInfo?._id || task.taskId || task._id) ? null : (task.subtaskInfo?._id || task.taskId || task._id))}
                                                            className="!px-1.5 text-xs text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                                                        >
                                                            Lịch sử ({task.history.filter(h => h.action === 'Đánh giá KPI' || (h.details && h.details.includes('Đánh giá KPI'))).length})
                                                        </Button>
                                                    )}
                                                    {task.status === 'DONE' && canEvaluate && (
                                                        <Button
                                                            size="small"
                                                            type="link"
                                                            icon={<StarFilled className="text-amber-500" />}
                                                            onClick={() => handleOpenEvaluate(task)}
                                                            className="!px-1 text-xs text-amber-600 font-medium hover:text-amber-700"
                                                        >
                                                            {task.evaluation?.evaluatedBy ? 'Sửa điểm KPI' : 'Chấm điểm KPI'}
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Hiển thị Người thực hiện đánh giá KPI */}
                                            {task.evaluation && (task.evaluation.evaluatedBy || task.evaluation.evaluatedAt) && (
                                                <div className="mt-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs text-gray-600 flex items-center justify-between flex-wrap gap-1">
                                                    <div className="flex items-center gap-1.5">
                                                        <CheckCircleFilled className="text-emerald-500 text-xs" />
                                                        <span>Người đánh giá: <b className="text-gray-800">{task.evaluation.evaluatedBy?.name || 'Lãnh đạo đơn vị'}</b></span>
                                                        {task.evaluation.evaluatedBy?.email && (
                                                            <span className="text-gray-400">({task.evaluation.evaluatedBy.email})</span>
                                                        )}
                                                    </div>
                                                    {task.evaluation.evaluatedAt && (
                                                        <span className="text-gray-400 text-[11px]">
                                                            Lúc: {dayjs(task.evaluation.evaluatedAt).format('DD/MM/YYYY HH:mm')}
                                                        </span>
                                                    )}
                                                </div>
                                            )}

                                            {/* Lịch sử đánh giá KPI (Lưu vết thao tác) */}
                                            {expandedHistoryTaskId === (task.subtaskInfo?._id || task.taskId || task._id) && Array.isArray(task.history) && (
                                                <div className="mt-2.5 p-2.5 bg-amber-50/70 border border-amber-200 rounded-lg text-xs space-y-2">
                                                    <div className="font-semibold text-amber-900 flex items-center gap-1.5 border-b border-amber-200/80 pb-1">
                                                        <HistoryOutlined className="text-amber-600" />
                                                        <span>Nhật ký / Lịch sử đánh giá KPI ({task.subtaskInfo ? `Việc con: ${task.subtaskInfo.title}` : task.title}):</span>
                                                    </div>
                                                    {(() => {
                                                        const evalHistories = task.history.filter(h => h.action === 'Đánh giá KPI' || (h.details && h.details.includes('Đánh giá KPI')));
                                                        if (evalHistories.length === 0) {
                                                            return <div className="italic text-gray-500 py-1">Chưa có bản ghi lịch sử đánh giá nào.</div>;
                                                        }
                                                        return (
                                                            <div className="space-y-1.5">
                                                                {evalHistories.slice().reverse().map((h, hIdx) => (
                                                                    <div key={hIdx} className="bg-white/80 p-2 rounded border border-amber-100 flex flex-col sm:flex-row sm:items-start justify-between gap-1">
                                                                        <div className="space-y-0.5">
                                                                            <div className="font-medium text-gray-800 flex items-center gap-1">
                                                                                <CaretRightOutlined className="text-amber-500 text-[10px]" />
                                                                                <span>Người thao tác: <b>{h.user?.name || 'Hệ thống'}</b></span>
                                                                                {h.user?.email && <span className="text-gray-400">({h.user.email})</span>}
                                                                            </div>
                                                                            <div className="text-gray-600 pl-3">
                                                                                {h.details}
                                                                            </div>
                                                                        </div>
                                                                        <span className="text-[11px] text-gray-400 shrink-0 sm:self-center">
                                                                            {dayjs(h.timestamp).format('DD/MM/YYYY HH:mm:ss')}
                                                                        </span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        );
                                                    })()}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                {filteredDrawerTasks.length > drawerPageSize && (
                                    <div className="flex justify-end pt-3">
                                        <Pagination
                                            current={drawerCurrentPage}
                                            pageSize={drawerPageSize}
                                            total={filteredDrawerTasks.length}
                                            onChange={(page, size) => {
                                                setDrawerCurrentPage(page);
                                                setDrawerPageSize(size);
                                            }}
                                            showSizeChanger
                                            showLessItems={true}
                                            responsive={true}
                                            pageSizeOptions={['5', '10', '20']}
                                            showTotal={(total, range) => `${range[0]}-${range[1]} của ${total} công việc`}
                                            size="small"
                                        />
                                    </div>
                                )}
                            </>
                        ) : (
                            <Empty 
                                description={
                                    hasActiveDrawerFilters 
                                        ? "Không tìm thấy công việc nào phù hợp với điều kiện tìm kiếm và bộ lọc" 
                                        : "Không có công việc nào trong kỳ này"
                                } 
                                className="py-8"
                            >
                                {hasActiveDrawerFilters && (
                                    <Button size="small" type="primary" ghost onClick={resetDrawerFilters}>
                                        Xóa bộ lọc để xem tất cả
                                    </Button>
                                )}
                            </Empty>
                        )}
                    </div>
                )}
            </Drawer>

            {/* Modal Chấm điểm KPI nghiệm thu theo chuẩn Phụ lục 4 */}
            <Modal
                title={
                    <div className="flex items-center gap-2 text-base text-gray-800">
                        <StarFilled className="text-amber-500 text-lg" />
                        <span>Đánh giá & Nghiệm thu KPI công việc (Phụ lục 4)</span>
                    </div>
                }
                open={isEvalModalVisible}
                onCancel={() => setIsEvalModalVisible(false)}
                onOk={handleSubmitEvaluate}
                confirmLoading={isSubmittingEval}
                okText="Lưu đánh giá"
                cancelText="Hủy"
                destroyOnClose
                width={560}
            >
                {evaluatingTask && (() => {
                    const taskStartDate = evaluatingTask.startDate;
                    const isFromOct2026 = taskStartDate ? (new Date(taskStartDate) >= new Date('2026-10-01T00:00:00.000Z')) : true;
                    const taskType = isFromOct2026 ? 'REGULAR' : (evaluatingTask.taskType || 'REGULAR');
                    const baseScore = isFromOct2026 ? 10 : (evaluatingTask.baseScore || (taskType === 'URGENT' ? 12 : 10));
                    const diffRate = evaluatingTask.difficultyRate || 1.0;
                    const maxScore = Number((baseScore * diffRate).toFixed(2));
                    const execScore = Number((baseScore * (0.3 * (evalProgressRate / 100) + 0.7 * (evalQualityRate / 100))).toFixed(2));
                    const actualScore = Number((execScore * diffRate).toFixed(2));

                    return (
                        <div className="space-y-4 py-2">
                            <div className="p-3 bg-blue-50/80 rounded-lg border border-blue-100 text-xs text-gray-700 space-y-1">
                                <div className="font-semibold text-gray-900 text-sm">{evaluatingTask.title}</div>
                                <div className="flex flex-wrap gap-x-3 text-gray-500">
                                    <span>Hạn chót: <b>{formatTaskDeadline(evaluatingTask.endDate)}</b></span>
                                    {evaluatingTask.completedAt && <span>Hoàn thành: <b>{dayjs(evaluatingTask.completedAt).format('DD/MM/YYYY HH:mm')}</b></span>}
                                </div>
                                <div className="flex flex-wrap gap-2 pt-1">
                                    <Tag color="blue">
                                        Thường xuyên (10đ)
                                    </Tag>
                                    <Tag color="cyan">Hệ số độ khó: {Math.round(diffRate * 100)}%</Tag>
                                    {evaluatingTask.outputResult && (
                                        <Tag color="purple">KQ: {evaluatingTask.outputResult}</Tag>
                                    )}
                                </div>
                            </div>

                            {/* Tiêu chí 1: Tiến độ % (Cột 6 Phụ lục 4 - 30%) */}
                            <div>
                                <div className="text-xs font-semibold text-gray-700 mb-1 flex items-center justify-between">
                                    <span>1. Tiến độ hoàn thành (Trọng số 30% - Cột 6):</span>
                                    <span className="text-blue-600 font-bold">{evalProgressRate}%</span>
                                </div>
                                <Select 
                                    value={evalProgressRate} 
                                    onChange={(v) => {
                                        setEvalProgressRate(v);
                                        if (v < 100) setEvalIsExceeded(false);
                                    }}
                                    style={{ width: '100%' }}
                                >
                                    <Option value={100}>100% - Hoàn thành đúng hoặc trước hạn</Option>
                                    <Option value={80}>80% - Chậm 1 đến 3 ngày làm việc</Option>
                                    <Option value={60}>60% - Chậm 4 đến 5 ngày làm việc</Option>
                                    <Option value={0}>0% - Chậm trên 5 ngày làm việc</Option>
                                </Select>
                            </div>

                            {/* Tiêu chí 2: Chất lượng / Kết quả % (Cột 7 Phụ lục 4 - 70%) - 5 mức theo CV 3818 */}
                            <div>
                                <div className="text-xs font-semibold text-gray-700 mb-1 flex items-center justify-between">
                                    <span>2. Kết quả / Chất lượng sản phẩm (Trọng số 70% - Cột 7):</span>
                                    <span className="text-emerald-600 font-bold">{evalQualityRate}%</span>
                                </div>
                                <Select 
                                    value={evalQualityRate} 
                                    onChange={(v) => {
                                        setEvalQualityRate(v);
                                        setEvalScore(v);
                                        setEvalRating(Math.min(5, Math.max(1, Math.round(v / 20))));
                                        if (v < 100) setEvalIsExceeded(false);
                                    }}
                                    style={{ width: '100%' }}
                                >
                                    <Option value={100}>100% - Sản phẩm bảo đảm đúng chủ trương, yêu cầu, có tính khả thi, được chấp nhận ngay</Option>
                                    <Option value={75}>75% - Sản phẩm cơ bản đáp ứng yêu cầu, hoàn thiện chỉnh sửa nhỏ không ảnh hưởng cốt lõi</Option>
                                    <Option value={50}>50% - Sản phẩm chưa đáp ứng đầy đủ yêu cầu, phải chỉnh sửa nội dung cơ bản</Option>
                                    <Option value={25}>25% - Sản phẩm có sai sót nghiêm trọng về nội dung, phải sửa cơ bản hoặc làm lại</Option>
                                    <Option value={0}>0% - Sản phẩm không bảo đảm yêu cầu, sai chủ trương/quan điểm, không chấp nhận</Option>
                                </Select>
                            </div>

                            {/* Bảng tính trực tiếp Phụ lục 4 */}
                            <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 space-y-1">
                                <div className="font-semibold text-amber-950 flex items-center justify-between border-b border-amber-200 pb-1">
                                    <span>Bảng tính điểm theo công thức Phụ lục 4:</span>
                                    <span>Điểm tối đa: <b>{maxScore}đ</b></span>
                                </div>
                                <div className="flex items-center justify-between pt-0.5">
                                    <span>Điểm thực hiện (Cột 8) = {baseScore} × (30% × {evalProgressRate}% + 70% × {evalQualityRate}%):</span>
                                    <span className="font-bold text-amber-800">{execScore}đ</span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span>Điểm quy đổi thực tế (Cột 9) = {execScore} × {Math.round(diffRate * 100)}%:</span>
                                    <span className="font-bold text-blue-700 text-sm">{actualScore}đ</span>
                                </div>
                            </div>

                            {/* Vượt yêu cầu và điểm thưởng */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                <div className="flex items-center p-2.5 bg-gray-50 rounded border border-gray-200">
                                    <Checkbox 
                                        checked={evalIsExceeded} 
                                        onChange={(e) => setEvalIsExceeded(e.target.checked)}
                                    >
                                        <span className="text-xs font-semibold text-gray-700">
                                            Vượt yêu cầu (Đánh dấu X - Cột 10)
                                        </span>
                                    </Checkbox>
                                </div>
                                <div className="p-2.5 bg-gray-50 rounded border border-gray-200 flex items-center justify-between">
                                    <span className="text-xs font-semibold text-gray-700">Điểm thưởng đề xuất:</span>
                                    <InputNumber 
                                        min={0} 
                                        max={20} 
                                        value={evalBonusScore} 
                                        onChange={(v) => setEvalBonusScore(v || 0)} 
                                        size="small" 
                                        className="w-24"
                                        addonAfter="đ"
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="text-xs font-semibold text-gray-700 mb-1">Nhận xét & Góp ý:</div>
                                <Input.TextArea 
                                    rows={2} 
                                    value={evalFeedback} 
                                    onChange={(e) => setEvalFeedback(e.target.value)} 
                                    placeholder="Ghi nhận xét về chất lượng sản phẩm, tinh thần phối hợp..."
                                />
                            </div>
                        </div>
                    );
                })()}
            </Modal>

            {/* Modal Xuất Phiếu đánh giá, xếp loại chất lượng viên chức tự động (Nghị định 90/2020) */}
            {isOfficerEvalModalVisible && officerEvalTarget && (
                <OfficerEvaluationModal
                    visible={isOfficerEvalModalVisible}
                    onCancel={() => {
                        setIsOfficerEvalModalVisible(false);
                        setOfficerEvalTarget(null);
                    }}
                    userKpi={officerEvalTarget}
                    periodName={selectedQuarter ? `Quý ${selectedQuarter}/${selectedYear}` : selectedMonth ? `Tháng ${selectedMonth}/${selectedYear}` : `Năm ${selectedYear}`}
                />
            )}
        </div>
    );
};

export default KpiDashboard;
