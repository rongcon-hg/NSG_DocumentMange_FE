import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
    Card, Row, Col, Select, Button, Space, Typography, Spin, 
    Empty, Tag, message, Radio, DatePicker, Divider, Tooltip 
} from 'antd';
import { 
    PrinterOutlined, FileExcelOutlined, FilePdfOutlined, 
    ReloadOutlined, UserOutlined, ApartmentOutlined, CalendarOutlined,
    FileTextOutlined, CheckCircleOutlined, TrophyOutlined
} from '@ant-design/icons';
import ExcelJS from 'exceljs';
import dayjs from 'dayjs';
import Cookies from 'js-cookie';
import { jwtDecode } from 'jwt-decode';
import { getKpiStats, evaluateTask } from '../../api/taskApi';
import { getAllDepartments } from '../../api/DepartmentAPI';
import { getAllUsers, getUserInfo } from '../../api/auth';
import { getPhuLuc1BRecords, saveOrSubmitPhuLuc1B, approvePhuLuc1B, undoApprovePhuLuc1B, markPhuLuc1BNotificationsRead } from '../../api/pl1bApi';
import { categorizeUsers, isBghUser } from '../../utils/userClassification';
import { useNotificationContext } from '../../context/NotificationContext';
import { removeVietnameseTones as removeAccents } from '../../utils/stringUtils';
import { getDefaultPL1BState, getAllPL1BItems, PL1B_MAX_SCORE_A, resolveEffectiveRank } from './pl1bConstants';
import { addPhuLuc1BSheet } from './pl1bExcelHelper';
import PhuLuc1BReport, { PhuLuc1BToolbar, PhuLuc1BHistoryModal } from './PhuLuc1BReport';

const { Title, Text } = Typography;
const { Option } = Select;
const API_URL = import.meta.env.VITE_API_URL || '';

// Helper xóa dấu tiếng Việt phục vụ tìm kiếm & đặt tên file
const removeVietnameseTones = (str) => {
    if (!str) return '';
    return str
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .toLowerCase()
        .replace(/[^a-zA-Z0-9]/g, '_');
};

// Helper hiển thị hệ số độ khó dạng % (100%, 110%, 120%)
const formatDiffRate = (diff) => {
    const n = diff !== undefined && diff !== null ? Number(diff) : 1.0;
    return `${Math.round(n * 100)}%`;
};

const TaskReportPage = () => {
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;
    const currentQuarter = Math.ceil(currentMonth / 3);

    const reportPrintRef = useRef(null);
    const [searchParams] = useSearchParams();
    const { refetchNotificationCounts, pl1bPendingList = [] } = useNotificationContext();

    // Filter states
    const [reportType, setReportType] = useState(() => {
        const typeParam = new URLSearchParams(window.location.search).get('type');
        if (typeParam === 'PL1B') return 'PL1B';
        if (typeParam === 'IPCV') return 'IPCV';
        if (typeParam === 'PL3') return 'PL3';
        return 'PL4';
    });

    useEffect(() => {
        const typeParam = searchParams.get('type');
        if (typeParam === 'PL1B') {
            setReportType('PL1B');
        } else if (typeParam === 'IPCV') {
            setReportType('IPCV');
        } else if (typeParam === 'PL3') {
            setReportType('PL3');
        } else if (typeParam === 'PL4') {
            setReportType('PL4');
        }
    }, [searchParams]);

    // Tự động đánh dấu đã đọc các thông báo Phụ lục 1B khi người dùng mở trang Báo cáo / Xuất DMCV -> iCPV
    useEffect(() => {
        if (reportType === 'PL1B' || reportType === 'IPCV') {
            markPhuLuc1BNotificationsRead().then((res) => {
                if (res?.modifiedCount > 0 && refetchNotificationCounts) {
                    refetchNotificationCounts();
                }
            });
        }
    }, [reportType]);

    // State lưu điểm tự đánh giá Phụ lục 1B (Mẫu 01-B) theo từng nhân sự & kỳ đánh giá
    const [pl1bStore, setPl1bStore] = useState(() => {
        try {
            const saved = localStorage.getItem('nsg_pl1b_eval_store');
            return saved ? JSON.parse(saved) : {};
        } catch (e) {
            return {};
        }
    });
    const [pl1bSubmitting, setPl1bSubmitting] = useState(false);
    const [pl1bApproving, setPl1bApproving] = useState(false);
    const [pl1bUndoing, setPl1bUndoing] = useState(false);
    const [historyModalState, setHistoryModalState] = useState({
        open: false,
        history: [],
        userName: '',
    });

    const getPl1bKeyForUser = (userId) => {
        const periodVal = periodType === 'QUARTER' ? `Q${selectedQuarter}` : periodType === 'MONTH' ? `M${selectedMonth}` : 'Y';
        return `${userId || 'DEFAULT'}_${selectedYear}_${periodVal}`;
    };

    const getEffectivePl1bState = (userObj, fallbackKeyId) => {
        const uid = userObj?._id || fallbackKeyId;
        const key = getPl1bKeyForUser(uid);
        const stored = pl1bStore[key];
        const base = stored || getDefaultPL1BState();
        return {
            ...base,
            dob: base.dob !== undefined && base.dob !== '' ? base.dob : (userObj?.birthDate || ''),
            partyRole: base.partyRole !== undefined && base.partyRole !== '' ? base.partyRole : (userObj?.partyPosition || ''),
            unionRole: base.unionRole !== undefined && base.unionRole !== '' ? base.unionRole : (userObj?.unionPosition || ''),
        };
    };

    const computePl1bScoreSummary = (record, pState) => {
        const scores = pState?.scores || {};
        let sumA = 0;
        getAllPL1BItems().forEach(it => {
            sumA += Number(scores[it.code] !== undefined ? scores[it.code] : it.maxScore);
        });
        const totalScoreA = Math.min(PL1B_MAX_SCORE_A, Math.round(sumA * 10) / 10);
        const kpiScore70 = record?.kpiScore70 !== undefined
            ? Number(record.kpiScore70)
            : Number((((record?.kpiScore || 0) * 70) / 100).toFixed(1));
        const bonusScore = Number(record?.totalBonusScore || 0);
        const finalTotalScore = Number(Math.min(100, Math.round((totalScoreA + kpiScore70 + bonusScore) * 10) / 10).toFixed(1));
        return { totalScoreA, kpiScore70, bonusScore, finalTotalScore };
    };

    const handleUpdatePl1bStateForUser = (userId, newState) => {
        const key = getPl1bKeyForUser(userId);
        setPl1bStore(prev => {
            const updated = { ...prev, [key]: newState };
            try {
                localStorage.setItem('nsg_pl1b_eval_store', JSON.stringify(updated));
            } catch { /* ignore storage quota */ }
            return updated;
        });
    };

    const applyServerPl1bRecordToStore = (serverRec) => {
        if (!serverRec) return;
        const uid = serverRec.user?._id || serverRec.user;
        if (!uid) return;
        const key = getPl1bKeyForUser(uid);
        const normalized = {
            _id: serverRec._id,
            scores: serverRec.scores || getDefaultPL1BState().scores,
            notes: serverRec.notes || {},
            selfRank: serverRec.selfRank || 'XS',
            approvedRank: serverRec.approvedRank || '',
            dob: serverRec.dob || serverRec.user?.birthDate || '',
            partyRole: serverRec.partyRole || serverRec.user?.partyPosition || '',
            unionRole: serverRec.unionRole || serverRec.user?.unionPosition || '',
            totalScoreA: serverRec.totalScoreA,
            kpiScore70: serverRec.kpiScore70,
            bonusScore: serverRec.bonusScore,
            finalTotalScore: serverRec.finalTotalScore,
            approvedScore: serverRec.approvedScore ?? null,
            authorityComment: serverRec.authorityComment || '',
            status: serverRec.status || 'DRAFT',
            submittedBy: serverRec.submittedBy || null,
            submittedAt: serverRec.submittedAt || null,
            approvedBy: serverRec.approvedBy || null,
            approvedAt: serverRec.approvedAt || null,
            reviewer: serverRec.reviewer || null,
            history: Array.isArray(serverRec.history) ? serverRec.history : [],
        };
        setPl1bStore(prev => {
            const updated = { ...prev, [key]: normalized };
            try {
                localStorage.setItem('nsg_pl1b_eval_store', JSON.stringify(updated));
            } catch { /* ignore storage quota */ }
            return updated;
        });
    };

    const syncUserProfileInMemory = (profileSync) => {
        if (!profileSync?.updated || !profileSync?.userProfile?._id) return;
        const { _id, birthDate, partyPosition, unionPosition } = profileSync.userProfile;
        setUsers(prev => prev.map(u => (
            String(u._id) === String(_id)
                ? { ...u, birthDate, partyPosition, unionPosition }
                : u
        )));
        setCurrentUserObj(prev => (
            prev && String(prev._id) === String(_id)
                ? { ...prev, birthDate, partyPosition, unionPosition }
                : prev
        ));
        setStatsData(prev => {
            if (!prev || !Array.isArray(prev.leaderboard)) return prev;
            return {
                ...prev,
                leaderboard: prev.leaderboard.map(rec => (
                    String(rec.user?._id) === String(_id)
                        ? { ...rec, user: { ...rec.user, birthDate, partyPosition, unionPosition } }
                        : rec
                )),
            };
        });
    };

    const handleSelectAllMaxForUser = (userId, baseState) => {
        const key = getPl1bKeyForUser(userId);
        const current = baseState || pl1bStore[key] || getDefaultPL1BState();
        const def = getDefaultPL1BState();
        handleUpdatePl1bStateForUser(userId, {
            ...current,
            scores: def.scores,
            selfRank: '',
            approvedRank: '',
            isManualRank: false,
        });
        message.success("Đã tích chọn tất cả Đảm bảo (Tối đa 30/30 điểm) cho Nhóm A!");
    };

    const handleResetScoresForUser = (userId, baseState) => {
        const key = getPl1bKeyForUser(userId);
        const current = baseState || pl1bStore[key] || getDefaultPL1BState();
        const zeroScores = {};
        getAllPL1BItems().forEach(it => {
            zeroScores[it.code] = 0;
        });
        handleUpdatePl1bStateForUser(userId, {
            ...current,
            scores: zeroScores,
            selfRank: '',
            approvedRank: '',
            isManualRank: false,
        });
        message.info("Đã đặt lại điểm tự đánh giá Nhóm A về 0.");
    };

    const handleSaveOrSubmitPl1b = async (record, action = 'SUBMIT') => {
        const userObj = record?.user || {};
        const targetUserId = userObj._id;
        if (!targetUserId) {
            message.error("Không xác định được cán bộ/nhân viên.");
            return;
        }
        const pState = getEffectivePl1bState(userObj, 0);
        const reviewerId = pState?.reviewer?._id || pState?.reviewer || null;

        if (action === 'SUBMIT' && requiresBghReviewer && !reviewerId) {
            message.warning("Tài khoản Cấp trưởng / Cấp phó vui lòng chọn Lãnh đạo Ban Giám hiệu phù hợp trước khi Gửi duyệt!");
            return;
        }

        const { totalScoreA, kpiScore70, bonusScore, finalTotalScore } = computePl1bScoreSummary(record, pState);
        const effectiveRank = resolveEffectiveRank(pState, finalTotalScore);

        setPl1bSubmitting(true);
        try {
            const payload = {
                targetUserId,
                periodType,
                year: selectedYear,
                quarter: periodType === 'QUARTER' ? selectedQuarter : null,
                month: periodType === 'MONTH' ? selectedMonth : null,
                scores: pState.scores || {},
                notes: pState.notes || {},
                selfRank: effectiveRank,
                dob: pState.dob || '',
                partyRole: pState.partyRole || '',
                unionRole: pState.unionRole || '',
                totalScoreA,
                kpiScore70,
                bonusScore,
                finalTotalScore,
                reviewerId,
                action,
            };
            const res = await saveOrSubmitPhuLuc1B(payload);
            if (res?.success) {
                applyServerPl1bRecordToStore(res.data);
                syncUserProfileInMemory(res.profileSync);
                refetchNotificationCounts?.();
                if (res.profileSync?.updated) {
                    message.success(
                        `${res.message} (Đã tự động lưu bổ sung thông tin hồ sơ thành viên vào Quản lý người dùng)`
                    );
                } else {
                    message.success(res.message || "Đã lưu Phụ lục 1B thành công!");
                }
            } else {
                message.error(res?.message || "Không thể lưu Phụ lục 1B");
            }
        } catch (err) {
            console.error("Lỗi lưu/gửi duyệt PL1B:", err);
            message.error(err?.message || "Lỗi khi lưu / gửi duyệt Phụ lục 1B");
        } finally {
            setPl1bSubmitting(false);
        }
    };

    const handleApprovePl1b = async (record) => {
        const userObj = record?.user || {};
        const targetUserId = userObj._id;
        if (!targetUserId) {
            message.error("Không xác định được cán bộ/nhân viên.");
            return;
        }
        const pState = getEffectivePl1bState(userObj, 0);
        const { totalScoreA, kpiScore70, bonusScore, finalTotalScore } = computePl1bScoreSummary(record, pState);

        setPl1bApproving(true);
        try {
            const autoOrCurrentRank = resolveEffectiveRank(pState, finalTotalScore);
            const effectiveRank = pState.approvedRank || autoOrCurrentRank;
            const payload = {
                targetUserId,
                periodType,
                year: selectedYear,
                quarter: periodType === 'QUARTER' ? selectedQuarter : null,
                month: periodType === 'MONTH' ? selectedMonth : null,
                scores: pState.scores || {},
                notes: pState.notes || {},
                selfRank: pState.selfRank || autoOrCurrentRank,
                approvedRank: effectiveRank,
                dob: pState.dob || '',
                partyRole: pState.partyRole || '',
                unionRole: pState.unionRole || '',
                totalScoreA,
                kpiScore70,
                bonusScore,
                finalTotalScore,
                approvedScore:
                    pState.approvedScore !== undefined && pState.approvedScore !== null && pState.approvedScore !== ''
                        ? Number(pState.approvedScore)
                        : finalTotalScore,
                authorityComment: pState.authorityComment || '',
            };
            const res = await approvePhuLuc1B(payload);
            if (res?.success) {
                applyServerPl1bRecordToStore(res.data);
                syncUserProfileInMemory(res.profileSync);
                refetchNotificationCounts?.();
                message.success(res.message || "Đã cập nhật thông tin và duyệt Phụ lục 1B thành công!");
            } else {
                message.error(res?.message || "Không thể duyệt Phụ lục 1B");
            }
        } catch (err) {
            console.error("Lỗi duyệt PL1B:", err);
            message.error(err?.message || "Lỗi khi duyệt Phụ lục 1B");
        } finally {
            setPl1bApproving(false);
        }
    };

    const handleUndoApprovePl1b = async (record) => {
        const userObj = record?.user || {};
        const targetUserId = userObj._id;
        if (!targetUserId) {
            message.error("Không xác định được cán bộ/nhân viên.");
            return;
        }
        setPl1bUndoing(true);
        try {
            const res = await undoApprovePhuLuc1B({
                targetUserId,
                periodType,
                year: selectedYear,
                quarter: periodType === 'QUARTER' ? selectedQuarter : null,
                month: periodType === 'MONTH' ? selectedMonth : null,
            });
            if (res?.success) {
                applyServerPl1bRecordToStore(res.data);
                refetchNotificationCounts?.();
                message.success(res.message || "Đã hoàn tác duyệt Phụ lục 1B thành công!");
            } else {
                message.error(res?.message || "Không thể hoàn tác duyệt Phụ lục 1B");
            }
        } catch (err) {
            console.error("Lỗi hoàn tác duyệt PL1B:", err);
            message.error(err?.message || "Lỗi khi hoàn tác duyệt Phụ lục 1B");
        } finally {
            setPl1bUndoing(false);
        }
    };

    const handleSelectPendingPl1bItem = (item) => {
        if (!item?.user?._id) return;
        setReportType('PL1B');
        if (item.periodType) setPeriodType(item.periodType);
        if (item.year) setSelectedYear(item.year);
        if (item.periodType === 'QUARTER' && item.quarter) setSelectedQuarter(item.quarter);
        if (item.periodType === 'MONTH' && item.month) setSelectedMonth(item.month);
        if (isBGH) {
            setSelectedDept("");
        }
        setSelectedUserId(item.user._id);
    };

    // Map danh sách các user đang có hồ sơ Phụ lục 1B chờ duyệt để gắn Tag nổi bật trong ô Chọn cán bộ
    const pendingPl1bByUserId = useMemo(() => {
        const map = {};
        (Array.isArray(pl1bPendingList) ? pl1bPendingList : []).forEach((item) => {
            const uid = item?.user?._id || item?.user;
            if (!uid) return;
            const key = String(uid);
            if (!map[key]) map[key] = [];
            const pText =
                item.periodType === 'QUARTER'
                    ? `Q${item.quarter}/${item.year}`
                    : item.periodType === 'MONTH'
                    ? `T${item.month}/${item.year}`
                    : `${item.year}`;
            map[key].push({ ...item, periodShort: pText });
        });
        return map;
    }, [pl1bPendingList]);

    const [periodType, setPeriodType] = useState('QUARTER'); // 'QUARTER' | 'MONTH' | 'YEAR'
    const [selectedQuarter, setSelectedQuarter] = useState(currentQuarter);
    const [selectedMonth, setSelectedMonth] = useState(currentMonth);
    const [selectedYear, setSelectedYear] = useState(currentYear);
    const [selectedDept, setSelectedDept] = useState(null);
    const [selectedUserId, setSelectedUserId] = useState(null);

    // Data states
    const [loading, setLoading] = useState(false);
    const [isExportingPdf, setIsExportingPdf] = useState(false);
    const [departments, setDepartments] = useState([]);
    const [users, setUsers] = useState([]);
    const [statsData, setStatsData] = useState(null);

    // User permissions & profile
    const [currentUserObj, setCurrentUserObj] = useState(null);
    const [currentUserRole, setCurrentUserRole] = useState('');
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
                const uId = decoded?.userId || decoded?._id || decoded?.id;
                setCurrentUserId(uId);

                if (uId) {
                    getUserInfo(uId).then(res => {
                        const u = res?.data || res?.user || res;
                        if (u) {
                            setCurrentUserObj(u);
                            const dept = u.department;
                            const deptId = typeof dept === 'object' ? dept?._id : dept;
                            const deptCode = typeof dept === 'object' ? dept?.departmentCode : null;
                            if (deptId) {
                                setUserDeptId(deptId.toString());
                            }
                            if (deptCode) {
                                setUserDeptCode(deptCode);
                            }
                        }
                    }).catch(err => console.error("Error fetching user info:", err));
                }
            } catch (err) {
                console.error("Token decode error:", err);
            }
        }
    }, []);

    // 1. BGH / Manager / Admin: Xem được tất cả mọi người và tất cả phòng ban
    const isManagerOrAdmin = useMemo(() => {
        return currentUserRole === 'admin' || currentUserRole === 'manager';
    }, [currentUserRole]);

    const isBGH = useMemo(() => {
        if (currentUserRole === 'admin' || currentUserRole === 'manager' || currentUserRole === 'bgh') return true;
        if (userDeptCode === 'BGH') return true;
        if (currentUserObj && isBghUser(currentUserObj)) return true;
        return false;
    }, [currentUserRole, userDeptCode, currentUserObj]);

    // 2. Cấp trưởng: Hiển thị hết thông tin của người dùng trong đơn vị mình
    const isCapTruong = useMemo(() => {
        if (isBGH) return false;
        return currentUserRole === 'staff' || currentUserRole === 'captruong';
    }, [isBGH, currentUserRole]);

    // 3. Cấp phó và Chuyên viên: Chỉ thấy thông tin của cá nhân mình thôi
    const isCapPhoOrChuyenVien = useMemo(() => {
        if (isBGH || isCapTruong) return false;
        return true;
    }, [isBGH, isCapTruong]);

    const bghUsers = useMemo(() => {
        return users.filter(u => isBghUser(u));
    }, [users]);

    // Cấp trưởng và Cấp phó khi gửi duyệt sẽ chọn Ban Giám hiệu phù hợp
    const requiresBghReviewer = useMemo(() => {
        return !isBGH && !isManagerOrAdmin && (isCapTruong || currentUserRole === 'cappho');
    }, [isBGH, isManagerOrAdmin, isCapTruong, currentUserRole]);

    // Tải danh mục phòng ban và người dùng
    useEffect(() => {
        const fetchData = async () => {
            try {
                const [deptRes, userRes] = await Promise.all([
                    getAllDepartments(),
                    getAllUsers()
                ]);

                const deptList = (deptRes?.AllDepartment || deptRes?.departments || deptRes?.data || (Array.isArray(deptRes) ? deptRes : []))
                    .filter((d) => d && !d.departmentName?.toLowerCase().includes("giải thể"));
                setDepartments(deptList);

                if (userRes && Array.isArray(userRes.users)) {
                    setUsers(userRes.users.filter(u => u.role !== null && u.email?.toLowerCase() !== 'qlvb@nsgpc.edu.vn'));
                }
            } catch (err) {
                console.error("Lỗi nạp dữ liệu ban đầu:", err);
            }
        };
        fetchData();
    }, []);

    // Đồng bộ phòng ban của người dùng hiện tại từ danh sách users
    useEffect(() => {
        if (currentUserId && users.length > 0) {
            const self = users.find(u => String(u._id) === String(currentUserId));
            if (self) {
                if (!currentUserObj) setCurrentUserObj(self);
                const d = self.department;
                const dId = typeof d === 'object' ? d?._id : d;
                const dCode = typeof d === 'object' ? d?.departmentCode : null;
                if (dId && !userDeptId) {
                    setUserDeptId(dId.toString());
                }
                if (dCode && !userDeptCode) {
                    setUserDeptCode(dCode);
                }
            }
        }
    }, [currentUserId, users, currentUserObj, userDeptId, userDeptCode]);

    // Xác định ID phòng ban của người dùng hiện tại
    const myEffectiveDeptId = useMemo(() => {
        if (userDeptId) return userDeptId.toString();
        const selfInList = users.find(u => String(u._id) === String(currentUserId));
        const d = selfInList?.department || currentUserObj?.department;
        const dId = typeof d === 'object' ? d?._id : d;
        return dId ? dId.toString() : null;
    }, [userDeptId, users, currentUserId, currentUserObj]);

    // Tên phòng ban của người dùng hiện tại
    const myEffectiveDeptName = useMemo(() => {
        const foundInDepts = departments.find(d => String(d._id) === String(myEffectiveDeptId));
        if (foundInDepts?.departmentName) return foundInDepts.departmentName;
        const selfInList = users.find(u => String(u._id) === String(currentUserId));
        const d = selfInList?.department || currentUserObj?.department;
        return typeof d === 'object' ? d?.departmentName : '';
    }, [departments, myEffectiveDeptId, users, currentUserId, currentUserObj]);

    // Thiết lập phòng ban mặc định theo vai trò:
    // - BGH: mặc định xem "Tất cả phòng ban / đơn vị" ("")
    // - Cấp trưởng, Cấp phó, Chuyên viên: luôn luôn gán và khóa vào đơn vị của chính mình
    useEffect(() => {
        if (!isBGH && myEffectiveDeptId) {
            if (selectedDept !== myEffectiveDeptId) {
                setSelectedDept(myEffectiveDeptId);
            }
        } else if (isBGH && selectedDept === null) {
            setSelectedDept("");
        }
    }, [isBGH, myEffectiveDeptId, selectedDept]);

    // Kiểm tra xem phòng ban đang chọn (hoặc phòng ban của user nếu là BGH) có phải là Ban Giám hiệu hay không
    const isBghDeptSelected = useMemo(() => {
        if (selectedDept) {
            const dept = departments.find(d => String(d._id) === String(selectedDept));
            if (dept && (dept.departmentCode === 'BGH' || (dept.departmentName || '').toLowerCase().includes('ban giám hiệu'))) {
                return true;
            }
        }
        return false;
    }, [selectedDept, departments]);

    // Lọc danh sách nhân viên theo quyền hạn và phòng ban:
    // - Cấp phó & Chuyên viên: CHỈ THẤY DUY NHẤT CHÍNH MÌNH
    // - Cấp trưởng: BẮT BUỘC CHỈ THẤY NHÂN SỰ TRONG ĐƠN VỊ MÌNH
    // - BGH / Admin / Manager: Xem toàn trường hoặc theo phòng ban đã chọn
    // - Khi chọn đơn vị Ban Giám hiệu: Chỉ hiển thị danh sách các cá nhân thuộc Ban Giám hiệu
    const filteredUsers = useMemo(() => {
        if (isCapPhoOrChuyenVien) {
            const found = users.filter(u => String(u._id) === String(currentUserId));
            if (found.length > 0) return found;
            const selfInList = users.find(u => String(u._id) === String(currentUserId));
            if (selfInList) return [selfInList];
            if (currentUserObj) return [currentUserObj];
            return [];
        }

        let list = users;
        if (isCapTruong) {
            // Cấp trưởng: BẮT BUỘC CHỈ LỌC NHÂN SỰ THUỘC ĐƠN VỊ CỦA MÌNH
            if (myEffectiveDeptId) {
                list = list.filter(u => {
                    const uDept = u.department?._id || u.department;
                    return String(uDept) === String(myEffectiveDeptId);
                });
            } else {
                return [];
            }
        } else if (isBghDeptSelected) {
            // Khi chọn Ban Giám hiệu: Chỉ lấy những cán bộ/nhân viên thuộc BGH
            list = list.filter(u => isBghUser(u));
        } else if (selectedDept) {
            // BGH / Admin / Manager đã chọn phòng ban cụ thể khác
            list = list.filter(u => {
                const uDept = u.department?._id || u.department;
                return String(uDept) === String(selectedDept);
            });
        }
        return list;
    }, [users, selectedDept, isBghDeptSelected, isBGH, isCapTruong, isCapPhoOrChuyenVien, currentUserId, myEffectiveDeptId, currentUserObj]);

    // Phân nhóm cán bộ / nhân viên theo nhóm chuẩn
    const userGroups = useMemo(() => {
        return categorizeUsers(filteredUsers);
    }, [filteredUsers]);

    // BỎ TỰ ĐỘNG CHỌN CÁN BỘ / NHÂN VIÊN:
    // Người dùng bắt buộc phải tự chọn từ danh sách để hiển thị báo cáo.
    // Nếu nhân sự đang chọn không còn nằm trong filteredUsers thì reset về null.
    useEffect(() => {
        if (selectedUserId && selectedUserId !== 'ALL') {
            const exists = filteredUsers.some(u => String(u._id) === String(selectedUserId));
            if (!exists) {
                setSelectedUserId(null);
            }
        }
    }, [filteredUsers, selectedUserId]);

    // Tải dữ liệu KPI từ Backend
    const fetchKpiData = async () => {
        if (!selectedUserId) {
            setStatsData(null);
            return;
        }
        setLoading(true);
        try {
            const params = {
                year: selectedYear,
            };
            if (periodType === 'QUARTER') {
                params.quarter = selectedQuarter;
            } else if (periodType === 'MONTH') {
                params.month = selectedMonth;
            }

            if (selectedDept) params.departmentId = selectedDept;
            if (selectedUserId && selectedUserId !== 'ALL') params.userId = selectedUserId;

            const [res, pl1bRes] = await Promise.all([
                getKpiStats(params),
                getPhuLuc1BRecords({ ...params, periodType }).catch(() => null),
            ]);
            if (res && res.success) {
                setStatsData(res.data);
            }
            if (pl1bRes && pl1bRes.success && Array.isArray(pl1bRes.data)) {
                pl1bRes.data.forEach(item => applyServerPl1bRecordToStore(item));
            }
        } catch (err) {
            console.error("Lỗi lấy dữ liệu KPI:", err);
            message.error("Không thể tải dữ liệu báo cáo");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (selectedUserId) {
            fetchKpiData();
        } else {
            setStatsData(null);
        }
    }, [periodType, selectedQuarter, selectedMonth, selectedYear, selectedDept, selectedUserId]);

    // Phân quyền cho phép chỉnh sửa Kết quả % (Cấp trưởng, Ban Giám hiệu, Admin, Manager)
    const canEditQualityRate = useMemo(() => {
        return isBGH || isCapTruong;
    }, [isBGH, isCapTruong]);

    // Xử lý cập nhật Kết quả % trực tiếp trên bảng dữ liệu
    const handleUpdateQualityRate = async (taskItem, newRate) => {
        const taskId = taskItem.taskId || taskItem._id;
        const subtaskId = taskItem.subtaskInfo?._id || null;

        if (!taskId) {
            message.error("Không tìm thấy mã công việc");
            return;
        }

        const prevQualityRate = taskItem.qualityRate;

        // Cập nhật lạc quan (optimistic update) trên statsData để UI và điểm KPI phản hồi ngay lập tức
        setStatsData(prev => {
            if (!prev || !prev.leaderboard) return prev;
            const updatedLeaderboard = prev.leaderboard.map(member => {
                const updatedDetails = member.details?.map(d => {
                    const matchTask = String(d.taskId || d._id) === String(taskId);
                    const matchSubtask = subtaskId ? String(d.subtaskInfo?._id) === String(subtaskId) : true;
                    if (matchTask && matchSubtask) {
                        return {
                            ...d,
                            qualityRate: newRate,
                            qualityScore: newRate,
                            evaluation: {
                                ...(d.evaluation || {}),
                                qualityRate: newRate
                            },
                            subtaskInfo: d.subtaskInfo ? {
                                ...d.subtaskInfo,
                                evaluation: {
                                    ...(d.subtaskInfo.evaluation || {}),
                                    qualityRate: newRate
                                }
                            } : null
                        };
                    }
                    return d;
                });
                return {
                    ...member,
                    details: updatedDetails
                };
            });
            return {
                ...prev,
                leaderboard: updatedLeaderboard
            };
        });

        try {
            await evaluateTask(taskId, {
                qualityRate: newRate,
                subtaskId: subtaskId || undefined
            });
            message.success("Đã lưu kết quả % đánh giá!");
        } catch (error) {
            console.error("Lỗi cập nhật kết quả %:", error);
            message.error(error.response?.data?.message || "Không thể lưu kết quả %, đã hoàn tác.");
            // Hoàn tác nếu lỗi
            setStatsData(prev => {
                if (!prev || !prev.leaderboard) return prev;
                const updatedLeaderboard = prev.leaderboard.map(member => {
                    const updatedDetails = member.details?.map(d => {
                        const matchTask = String(d.taskId || d._id) === String(taskId);
                        const matchSubtask = subtaskId ? String(d.subtaskInfo?._id) === String(subtaskId) : true;
                        if (matchTask && matchSubtask) {
                            return {
                                ...d,
                                qualityRate: prevQualityRate,
                                qualityScore: prevQualityRate
                            };
                        }
                        return d;
                    });
                    return {
                        ...member,
                        details: updatedDetails
                    };
                });
                return {
                    ...prev,
                    leaderboard: updatedLeaderboard
                };
            });
        }
    };

    // Danh sách bản ghi báo cáo cần render (1 cá nhân hoặc toàn bộ đơn vị)
    const recordsToRender = useMemo(() => {
        if (!selectedUserId || !statsData?.leaderboard || statsData.leaderboard.length === 0) return [];
        if (selectedUserId === 'ALL') {
            return statsData.leaderboard;
        }
        const found = statsData.leaderboard.find(item => item.user?._id === selectedUserId);
        return found ? [found] : [];
    }, [statsData, selectedUserId]);

    // Lấy thông tin cán bộ đại diện được chọn
    const currentUserRecord = recordsToRender[0] || null;

    // Thông tin kỳ đánh giá dạng văn bản
    const periodLabel = useMemo(() => {
        if (periodType === 'QUARTER') {
            const qRoman = selectedQuarter === 1 ? 'I' : selectedQuarter === 2 ? 'II' : selectedQuarter === 3 ? 'III' : 'IV';
            return `QUÝ ${qRoman}, NĂM ${selectedYear}`;
        }
        if (periodType === 'MONTH') return `THÁNG ${selectedMonth}, NĂM ${selectedYear}`;
        return `NĂM ${selectedYear}`;
    }, [periodType, selectedQuarter, selectedMonth, selectedYear]);

    // Helper tạo trang Excel cho Phụ lục 3 với đầy đủ kẻ ô và canh lề chuẩn
    const addPhuLuc3Sheet = (workbook, record, sheetName) => {
        const user = record.user || {};
        const userName = user.name || '';
        const userPosition = user.position?.positionName || '';
        const details = record.details || [];

        const ws = workbook.addWorksheet(sheetName, {
            pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1 }
        });

        // 9 cột chuẩn
        ws.columns = [
            { key: 'col1', width: 6 },   // TT
            { key: 'col2', width: 34 },  // Tên công việc
            { key: 'col3', width: 22 },  // Kết quả đầu ra
            { key: 'col4', width: 16 },  // Thời hạn hoàn thành
            { key: 'col5', width: 16 },  // Loại công việc
            { key: 'col6', width: 12 },  // Điểm chuẩn
            { key: 'col7', width: 14 },  // Hệ số độ khó
            { key: 'col8', width: 16 },  // Điểm quy đổi tối đa
            { key: 'col9', width: 32 },  // Minh chứng
        ];

        const thinBorder = {
            top: { style: 'thin', color: { argb: 'FF000000' } },
            left: { style: 'thin', color: { argb: 'FF000000' } },
            bottom: { style: 'thin', color: { argb: 'FF000000' } },
            right: { style: 'thin', color: { argb: 'FF000000' } }
        };

        // Row 1: Phụ lục 3
        const r1 = ws.addRow(['', '', '', '', '', '', '', '', 'Phụ lục 3']);
        r1.getCell(9).font = { name: 'Times New Roman', size: 11, bold: true, italic: true };
        r1.getCell(9).alignment = { horizontal: 'right', vertical: 'middle' };

        // Row 2: Header cơ quan
        ws.mergeCells('A2:D2');
        ws.mergeCells('E2:I2');
        const r2 = ws.getRow(2);
        r2.getCell(1).value = 'ỦY BAN NHÂN DÂN';
        r2.getCell(1).font = { name: 'Times New Roman', size: 11 };
        r2.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r2.getCell(5).value = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM';
        r2.getCell(5).font = { name: 'Times New Roman', size: 11, bold: true };
        r2.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };

        // Row 3
        ws.mergeCells('A3:D3');
        ws.mergeCells('E3:I3');
        const r3 = ws.getRow(3);
        r3.getCell(1).value = 'THÀNH PHỐ HỒ CHÍ MINH';
        r3.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true };
        r3.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r3.getCell(5).value = 'Độc lập - Tự do - Hạnh phúc';
        r3.getCell(5).font = { name: 'Times New Roman', size: 11, bold: true, underline: true };
        r3.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };

        // Row 4
        ws.mergeCells('A4:D4');
        const r4 = ws.getRow(4);
        r4.getCell(1).value = 'TRƯỜNG CAO ĐẲNG BÁCH KHOA NAM SÀI GÒN';
        r4.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true, underline: true };
        r4.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

        ws.addRow([]); // Row 5

        // Row 6: Tiêu đề chính
        ws.mergeCells('A6:I6');
        const r6 = ws.getRow(6);
        r6.getCell(1).value = 'DANH MỤC SẢN PHẨM CÔNG VIỆC CỦA CÁ NHÂN';
        r6.getCell(1).font = { name: 'Times New Roman', size: 14, bold: true };
        r6.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

        // Row 7: Kỳ đánh giá
        ws.mergeCells('A7:I7');
        const r7 = ws.getRow(7);
        r7.getCell(1).value = periodLabel;
        r7.getCell(1).font = { name: 'Times New Roman', size: 12, bold: true, italic: true };
        r7.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

        ws.addRow([]); // Row 8

        // Row 9 & 10: Thông tin cá nhân
        const r9 = ws.addRow([`Họ và tên: ${userName}`]);
        r9.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true };
        const r10 = ws.addRow([`Chức vụ: ${userPosition}`]);
        r10.getCell(1).font = { name: 'Times New Roman', size: 11 };

        ws.addRow([]); // Row 11

        // Header Table
        const headerRow = ws.addRow([
            'TT',
            'Tên công việc',
            'Kết quả đầu ra',
            'Thời hạn hoàn thành',
            'Loại công việc',
            'Điểm chuẩn',
            'Hệ số độ khó',
            'Điểm quy đổi tối đa',
            'Minh chứng/thể hiện số liệu kết quả đối với các nhiệm vụ vượt tiến độ'
        ]);
        headerRow.height = 36;
        for (let c = 1; c <= 9; c++) {
            const cell = headerRow.getCell(c);
            cell.font = { name: 'Times New Roman', size: 10, bold: true };
            cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
            cell.border = thinBorder;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
        }

        // Subheader (1) to (9)
        const subHeader = ws.addRow(['(1)', '(2)', '(3)', '(4)', '(5)', '(6)', '(7)', '(8)', '(9)']);
        subHeader.height = 20;
        for (let c = 1; c <= 9; c++) {
            const cell = subHeader.getCell(c);
            cell.font = { name: 'Times New Roman', size: 10, italic: true };
            cell.alignment = { horizontal: 'center', vertical: 'middle' };
            cell.border = thinBorder;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9F9F9' } };
        }

        let totalExceeded = 0;
        let totalBonus = 0;

        details.forEach((t, idx) => {
            const taskStartDate = t.subtaskInfo?.startDate || t.startDate;
            const isFromOct2026 = taskStartDate ? (new Date(taskStartDate) >= new Date('2026-10-01T00:00:00.000Z')) : true;
            const base = isFromOct2026 ? 10 : (t.baseScore !== undefined ? t.baseScore : (t.taskType === 'URGENT' ? 12 : 10));
            const diff = t.difficultyRate !== undefined ? t.difficultyRate : 1.0;
            const maxS = Number((base * diff).toFixed(2));
            const typeName = isFromOct2026 ? 'Thường xuyên' : (t.taskType === 'URGENT' || t.priority === 'URGENT' || t.priority === 'FLASH' ? 'Đột xuất' : 'Thường xuyên');
            const output = t.outputResult || (t.description ? t.description.slice(0, 50) : 'Hoàn thành');
            const deadlineRaw = t.subtaskInfo?.endDate || t.endDate;
            const compDateRaw = t.subtaskInfo?.completedAt || t.completedAt;
            const deadline = deadlineRaw ? dayjs(deadlineRaw).format('DD/MM/YYYY') : '';
            const compDate = compDateRaw;
            const compDay = compDateRaw ? dayjs(compDateRaw).format('YYYY-MM-DD') : '';
            const endDay = deadlineRaw ? dayjs(deadlineRaw).format('YYYY-MM-DD') : '';
            const todayDay = dayjs().format('YYYY-MM-DD');

            let isOverdueOrLate = false;
            if (compDay && endDay) {
                if (compDay > endDay) {
                    isOverdueOrLate = true;
                }
            } else if (!compDay && endDay) {
                if (todayDay > endDay) {
                    isOverdueOrLate = true;
                }
            }
            if (t.isLate || t.isOverdue || (t.workingDaysLate && t.workingDaysLate > 0) || (t.daysLate && t.daysLate > 0) || (Boolean(compDay) && t.isOnTime === false)) {
                isOverdueOrLate = true;
            }

            // Xác định hoàn thành trước hạn / vượt tiến độ:
            // TUYỆT ĐỐI chỉ tính trước hạn khi KHÔNG bị trễ/quá hạn
            let isTaskEarlyOrExceeded = false;
            if (!isOverdueOrLate && compDay && endDay) {
                if (compDay < endDay || Boolean(t.isExceeded)) {
                    isTaskEarlyOrExceeded = true;
                }
            }

            // Cột (9):
            // - Nếu trễ hạn: Ghi "Hoàn thành trễ hạn (ngày hoàn thành)"
            // - Nếu chưa hoàn thành mà quá hạn: Ghi "Quá hạn"
            // - Nếu trước hạn: Ghi "Hoàn thành trước hạn (ngày hoàn thành)"
            // - Nếu đúng hạn (compDay === endDay): Để trống
            let proof = '';
            if (compDate && isOverdueOrLate) {
                proof = `Hoàn thành trễ hạn (${dayjs(compDate).format('DD/MM/YYYY')})`;
            } else if (!compDate && isOverdueOrLate) {
                proof = 'Quá hạn';
            } else if (isTaskEarlyOrExceeded) {
                const compDateStr = compDate ? dayjs(compDate).format('DD/MM/YYYY') : '';
                proof = compDateStr ? `Hoàn thành trước hạn (${compDateStr})` : 'Hoàn thành trước hạn';
            } else {
                proof = '';
            }

            if (isTaskEarlyOrExceeded) totalExceeded += 1;
            if (t.bonusScore) totalBonus += Number(t.bonusScore);

            const row = ws.addRow([
                idx + 1,
                t.subtaskInfo?.title ? `${t.title} (Việc con: ${t.subtaskInfo.title})` : (t.title || ''),
                output,
                deadline,
                typeName,
                base,
                formatDiffRate(diff),
                maxS,
                proof
            ]);
            row.height = 28;
            row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            row.getCell(3).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(8).alignment = { horizontal: 'center', vertical: 'middle', bold: true };
            row.getCell(9).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

            for (let c = 1; c <= 9; c++) {
                const isLateCell = isOverdueOrLate && (c === 4 || c === 9);
                row.getCell(c).font = {
                    name: 'Times New Roman',
                    size: 11,
                    bold: c === 8 || isLateCell || (c === 9 && isTaskEarlyOrExceeded),
                    color: isLateCell ? { argb: 'FFFF0000' } : undefined
                };
                row.getCell(c).border = thinBorder;
            }
        });

        // Tổng kết chân bảng Phụ lục 3
        const sumRow1 = ws.addRow(['Tổng số nhiệm vụ thực hiện trong quý', '', details.length, '', '', '', '', '', '']);
        sumRow1.height = 24;
        ws.mergeCells(`A${sumRow1.number}:B${sumRow1.number}`);
        ws.mergeCells(`D${sumRow1.number}:I${sumRow1.number}`);
        for (let c = 1; c <= 9; c++) {
            sumRow1.getCell(c).border = thinBorder;
            sumRow1.getCell(c).font = { name: 'Times New Roman', size: 11, bold: true };
        }
        sumRow1.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
        sumRow1.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true, italic: true };
        sumRow1.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };

        const sumRow2 = ws.addRow(['Tổng số nhiệm vụ vượt tiến độ/chất lượng', '', totalExceeded > 0 ? totalExceeded : '....', '', '', '', '', '', '']);
        sumRow2.height = 24;
        ws.mergeCells(`A${sumRow2.number}:B${sumRow2.number}`);
        ws.mergeCells(`D${sumRow2.number}:I${sumRow2.number}`);
        for (let c = 1; c <= 9; c++) {
            sumRow2.getCell(c).border = thinBorder;
            sumRow2.getCell(c).font = { name: 'Times New Roman', size: 11, bold: true };
        }
        sumRow2.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
        sumRow2.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true, italic: true };
        sumRow2.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };

        const sumRow3 = ws.addRow(['Tổng số điểm thưởng được đề xuất trong các nhiệm vụ vượt tiến độ/đạt chất lượng', '', totalBonus > 0 ? `+${totalBonus}đ` : '....', '', '', '', '', '', '']);
        sumRow3.height = 24;
        ws.mergeCells(`A${sumRow3.number}:B${sumRow3.number}`);
        ws.mergeCells(`D${sumRow3.number}:I${sumRow3.number}`);
        for (let c = 1; c <= 9; c++) {
            sumRow3.getCell(c).border = thinBorder;
            sumRow3.getCell(c).font = { name: 'Times New Roman', size: 11, bold: true };
        }
        sumRow3.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
        sumRow3.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true, italic: true };
        sumRow3.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };

        ws.addRow([]);
        ws.addRow([]);

        // Chữ ký
        const sigRow1 = ws.addRow([
            '', '', '', '', '', '',
            `TP. Hồ Chí Minh, ngày ... tháng ... năm ${selectedYear}`, '', ''
        ]);
        ws.mergeCells(`G${sigRow1.number}:I${sigRow1.number}`);
        sigRow1.getCell(7).font = { name: 'Times New Roman', size: 11, italic: true };
        sigRow1.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };

        const sigRow2 = ws.addRow([
            'XÁC NHẬN CỦA LÃNH ĐẠO ĐƠN VỊ', '', '', '', '', '',
            'CÁ NHÂN LẬP DANH MỤC SẢN PHẨM CÔNG VIỆC', '', ''
        ]);
        ws.mergeCells(`A${sigRow2.number}:D${sigRow2.number}`);
        ws.mergeCells(`G${sigRow2.number}:I${sigRow2.number}`);
        sigRow2.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true };
        sigRow2.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        sigRow2.getCell(7).font = { name: 'Times New Roman', size: 11, bold: true };
        sigRow2.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };

        const sigRow3 = ws.addRow([
            '(Ký, ghi rõ họ tên)', '', '', '', '', '',
            '(Ký, ghi rõ họ tên)', '', ''
        ]);
        ws.mergeCells(`A${sigRow3.number}:D${sigRow3.number}`);
        ws.mergeCells(`G${sigRow3.number}:I${sigRow3.number}`);
        sigRow3.getCell(1).font = { name: 'Times New Roman', size: 10, italic: true };
        sigRow3.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        sigRow3.getCell(7).font = { name: 'Times New Roman', size: 10, italic: true };
        sigRow3.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };

        ws.addRow([]);
        ws.addRow([]);
        ws.addRow([]);

        const sigRowName = ws.addRow([
            '', '', '', '', '', '',
            userName, '', ''
        ]);
        ws.mergeCells(`G${sigRowName.number}:I${sigRowName.number}`);
        sigRowName.getCell(7).font = { name: 'Times New Roman', size: 11, bold: true };
        sigRowName.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };
    };

    // Helper tạo trang Excel cho Phụ lục 4 với đầy đủ kẻ ô và canh lề chuẩn
    const addPhuLuc4Sheet = (workbook, record, sheetName) => {
        const user = record.user || {};
        const userName = user.name || '';
        const userPosition = user.position?.positionName || '';
        const details = record.details || [];

        const ws = workbook.addWorksheet(sheetName, {
            pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 }
        });

        // 10 cột chuẩn
        ws.columns = [
            { key: 'col1', width: 6 },   // TT
            { key: 'col2', width: 35 },  // Tên công việc
            { key: 'col3', width: 12 },  // Điểm chuẩn
            { key: 'col4', width: 14 },  // Hệ số độ khó
            { key: 'col5', width: 15 },  // Điểm quy đổi tối đa
            { key: 'col6', width: 12 },  // Tiến độ %
            { key: 'col7', width: 12 },  // Kết quả %
            { key: 'col8', width: 16 },  // Điểm thực hiện
            { key: 'col9', width: 16 },  // Điểm quy đổi thực tế
            { key: 'col10', width: 22 }, // Công việc vượt yêu cầu (đánh dấu X)
        ];

        const thinBorder = {
            top: { style: 'thin', color: { argb: 'FF000000' } },
            left: { style: 'thin', color: { argb: 'FF000000' } },
            bottom: { style: 'thin', color: { argb: 'FF000000' } },
            right: { style: 'thin', color: { argb: 'FF000000' } }
        };

        // Row 1: Phụ lục 4
        const r1 = ws.addRow(['', '', '', '', '', '', '', '', '', 'Phụ lục 4']);
        r1.getCell(10).font = { name: 'Times New Roman', size: 11, bold: true, italic: true };
        r1.getCell(10).alignment = { horizontal: 'right', vertical: 'middle' };

        // Row 2: Cơ quan
        ws.mergeCells('A2:E2');
        ws.mergeCells('F2:J2');
        const r2 = ws.getRow(2);
        r2.getCell(1).value = 'ỦY BAN NHÂN DÂN';
        r2.getCell(1).font = { name: 'Times New Roman', size: 11 };
        r2.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r2.getCell(6).value = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM';
        r2.getCell(6).font = { name: 'Times New Roman', size: 11, bold: true };
        r2.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };

        // Row 3
        ws.mergeCells('A3:E3');
        ws.mergeCells('F3:J3');
        const r3 = ws.getRow(3);
        r3.getCell(1).value = 'THÀNH PHỐ HỒ CHÍ MINH';
        r3.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true };
        r3.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        r3.getCell(6).value = 'Độc lập - Tự do - Hạnh phúc';
        r3.getCell(6).font = { name: 'Times New Roman', size: 11, bold: true, underline: true };
        r3.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };

        // Row 4
        ws.mergeCells('A4:E4');
        const r4 = ws.getRow(4);
        r4.getCell(1).value = 'TRƯỜNG CAO ĐẲNG BÁCH KHOA NAM SÀI GÒN';
        r4.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true, underline: true };
        r4.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

        ws.addRow([]); // Row 5

        // Row 6: Tiêu đề
        ws.mergeCells('A6:J6');
        const r6 = ws.getRow(6);
        r6.getCell(1).value = 'BẢNG TÍNH ĐIỂM KPI CỦA CÁ NHÂN';
        r6.getCell(1).font = { name: 'Times New Roman', size: 14, bold: true };
        r6.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

        // Row 7: Kỳ đánh giá
        ws.mergeCells('A7:J7');
        const r7 = ws.getRow(7);
        r7.getCell(1).value = periodLabel;
        r7.getCell(1).font = { name: 'Times New Roman', size: 12, bold: true, italic: true };
        r7.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

        ws.addRow([]); // Row 8

        // Row 9 & 10: Họ tên & Chức vụ
        const r9 = ws.addRow([`Họ và tên: ${userName}`]);
        r9.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true };
        const r10 = ws.addRow([`Chức vụ: ${userPosition}`]);
        r10.getCell(1).font = { name: 'Times New Roman', size: 11 };

        ws.addRow([]); // Row 11

        // Header bảng 10 cột
        const headerRow = ws.addRow([
            'TT',
            'Tên công việc',
            'Điểm chuẩn',
            'Hệ số độ khó',
            'Điểm quy đổi tối đa',
            'Tiến độ %',
            'Kết quả %',
            'Điểm thực hiện',
            'Điểm quy đổi thực tế',
            'Công việc vượt yêu cầu về tiến độ/ chất lượng (đánh dấu X)'
        ]);
        headerRow.height = 36;
        for (let c = 1; c <= 10; c++) {
            const cell = headerRow.getCell(c);
            cell.font = { name: 'Times New Roman', size: 10, bold: true };
            cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
            cell.border = thinBorder;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
        }

        // Subheader (1) to (10)
        const subHeader = ws.addRow(['(1)', '(2)', '(3)', '(4)', '(5)', '(6)', '(7)', '(8)', '(9)', '(10)']);
        subHeader.height = 20;
        for (let c = 1; c <= 10; c++) {
            const cell = subHeader.getCell(c);
            cell.font = { name: 'Times New Roman', size: 10, italic: true };
            cell.alignment = { horizontal: 'center', vertical: 'middle' };
            cell.border = thinBorder;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9F9F9' } };
        }

        let sumMax = 0;
        let sumActual = 0;
        let totalExceeded = 0;
        let totalBonus = 0;

        details.forEach((t, idx) => {
            const isDone = (t.subtaskInfo ? t.subtaskInfo.status === 'DONE' : t.status === 'DONE');
            let isPending = false;
            if (t.isPendingWithinDeadline !== undefined) {
                isPending = Boolean(t.isPendingWithinDeadline);
            } else if (!isDone) {
                const deadlineStr = t.subtaskInfo?.endDate || t.endDate;
                if (!deadlineStr) {
                    isPending = true;
                } else {
                    const deadline = new Date(deadlineStr);
                    deadline.setHours(23, 59, 59, 999);
                    isPending = (new Date().getTime() <= deadline.getTime());
                }
            }

            const taskStartDate = t.subtaskInfo?.startDate || t.startDate;
            const isFromOct2026 = taskStartDate ? (new Date(taskStartDate) >= new Date('2026-10-01T00:00:00.000Z')) : true;
            const base = isFromOct2026 ? 10 : (t.baseScore !== undefined ? t.baseScore : (t.taskType === 'URGENT' ? 12 : 10));
            const diff = t.difficultyRate !== undefined ? t.difficultyRate : 1.0;
            const maxS = Number((base * diff).toFixed(2));
            
            let progText = '';
            let qualText = '';
            let execVal = '';
            let actVal = '';
            let exc = '';

            if (!isPending) {
                const prog = t.progressRate !== undefined && t.progressRate !== null 
                    ? t.progressRate 
                    : (isDone ? (t.isOnTime ? 100 : 80) : 0);
                const qual = t.qualityRate !== undefined && t.qualityRate !== null 
                    ? t.qualityRate 
                    : (isDone ? 100 : (isFromOct2026 ? 0 : 60));
                const exec = Number((base * (0.3 * (prog / 100) + 0.7 * (qual / 100))).toFixed(2));
                const act = Number((exec * diff).toFixed(2));
                
                progText = `${prog}%`;
                qualText = `${qual}%`;
                execVal = exec;
                actVal = act;
                exc = t.isExceeded ? 'X' : '';
                
                sumMax += maxS;
                sumActual += act;
                if (t.isExceeded) totalExceeded += 1;
            }
            if (t.bonusScore) totalBonus += Number(t.bonusScore);

            const row = ws.addRow([
                idx + 1,
                t.subtaskInfo?.title ? `${t.title} (Việc con: ${t.subtaskInfo.title})` : (t.title || ''),
                base,
                formatDiffRate(diff),
                maxS,
                progText,
                qualText,
                execVal,
                actVal,
                exc
            ]);
            row.height = 28;
            row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(2).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
            row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle', bold: true };
            row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };
            row.getCell(9).alignment = { horizontal: 'center', vertical: 'middle', bold: true };
            row.getCell(10).alignment = { horizontal: 'center', vertical: 'middle', bold: true };

            for (let c = 1; c <= 10; c++) {
                row.getCell(c).font = { name: 'Times New Roman', size: 11, bold: (c === 5 || c === 9 || c === 10) };
                row.getCell(c).border = thinBorder;
                if (c === 10 && exc) {
                    row.getCell(c).font = { name: 'Times New Roman', size: 12, bold: true, color: { argb: 'FFCC0000' } };
                }
            }
        });

        const valA = Number(sumMax.toFixed(2));
        const valB = Number(sumActual.toFixed(2));
        const kpi70 = valA > 0 ? Number(Math.min(70, (valB / valA) * 70).toFixed(1)) : 0;

        const yellowFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFEB3B' } };

        // Dòng Điểm giá trị A & B
        const sumRow = ws.addRow([
            '', '', '', 'Điểm giá trị A', valA,
            '', '', 'Điểm giá trị B', valB, ''
        ]);
        sumRow.height = 24;
        ws.mergeCells(`A${sumRow.number}:D${sumRow.number}`);
        ws.mergeCells(`F${sumRow.number}:H${sumRow.number}`);
        
        for (let c = 1; c <= 10; c++) {
            sumRow.getCell(c).border = thinBorder;
            sumRow.getCell(c).font = { name: 'Times New Roman', size: 11, bold: true };
        }
        sumRow.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' };
        sumRow.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true, italic: true };
        sumRow.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
        sumRow.getCell(5).fill = yellowFill;

        sumRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
        sumRow.getCell(6).font = { name: 'Times New Roman', size: 11, bold: true, italic: true };
        sumRow.getCell(9).alignment = { horizontal: 'center', vertical: 'middle' };
        sumRow.getCell(9).fill = yellowFill;

        // Dòng III (Điểm KPI)
        const kpiRow = ws.addRow([
            'III',
            'Điểm KPI theo kết quả thực hiện nhiệm vụ = (B/A) × 70 điểm:',
            '', '', '',
            kpi70, '',
            '(Điểm này được sử dụng để đưa vào cột Điểm đạt được, phần I-B, mẫu 1. Bản tự nhận xét, đánh giá của cá nhân)',
            '', ''
        ]);
        kpiRow.height = 28;
        ws.mergeCells(`B${kpiRow.number}:E${kpiRow.number}`);
        ws.mergeCells(`F${kpiRow.number}:G${kpiRow.number}`);
        ws.mergeCells(`H${kpiRow.number}:J${kpiRow.number}`);

        for (let c = 1; c <= 10; c++) {
            const cell = kpiRow.getCell(c);
            cell.border = thinBorder;
            cell.fill = yellowFill;
        }
        kpiRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        kpiRow.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true };
        kpiRow.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
        kpiRow.getCell(2).font = { name: 'Times New Roman', size: 11, bold: true };
        kpiRow.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
        kpiRow.getCell(6).font = { name: 'Times New Roman', size: 13, bold: true, color: { argb: 'FF1E3A8A' } };
        kpiRow.getCell(8).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
        kpiRow.getCell(8).font = { name: 'Times New Roman', size: 10, italic: true };

        // Dòng IV (Vượt tiến độ)
        const excRow = ws.addRow([
            'IV',
            'Tổng số nhiệm vụ vượt tiến độ và đạt yêu cầu chất lượng (đánh dấu X tại cột 10):',
            '', '', '', '',
            `${totalExceeded} nhiệm vụ`,
            '', '', ''
        ]);
        excRow.height = 24;
        ws.mergeCells(`B${excRow.number}:F${excRow.number}`);
        ws.mergeCells(`G${excRow.number}:J${excRow.number}`);
        for (let c = 1; c <= 10; c++) {
            excRow.getCell(c).border = thinBorder;
            excRow.getCell(c).font = { name: 'Times New Roman', size: 11, bold: true };
        }
        excRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        excRow.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
        excRow.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };

        // Dòng V (Điểm thưởng)
        const bonusRow = ws.addRow([
            'V',
            'Tổng số điểm thưởng được đề xuất trong các nhiệm vụ vượt tiến độ/đạt chất lượng:',
            '', '', '', '',
            totalBonus > 0 ? `${totalBonus} điểm` : '.... điểm',
            '', '', ''
        ]);
        bonusRow.height = 24;
        ws.mergeCells(`B${bonusRow.number}:F${bonusRow.number}`);
        ws.mergeCells(`G${bonusRow.number}:J${bonusRow.number}`);
        for (let c = 1; c <= 10; c++) {
            bonusRow.getCell(c).border = thinBorder;
            bonusRow.getCell(c).font = { name: 'Times New Roman', size: 11, bold: true };
        }
        bonusRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        bonusRow.getCell(2).alignment = { horizontal: 'left', vertical: 'middle' };
        bonusRow.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };

        ws.addRow([]);
        ws.addRow([]);

        // Phần ký tên
        const sigRow1 = ws.addRow([
            '', '', '', '', '', '', '',
            `TP. Hồ Chí Minh, ngày ... tháng ... năm ${selectedYear}`,
            '', ''
        ]);
        ws.mergeCells(`H${sigRow1.number}:J${sigRow1.number}`);
        sigRow1.getCell(8).font = { name: 'Times New Roman', size: 11, italic: true };
        sigRow1.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };

        const sigRow2 = ws.addRow([
            'XÁC NHẬN CỦA LÃNH ĐẠO ĐƠN VỊ',
            '', '', '', '', '', '',
            'CÁ NHÂN ĐÁNH GIÁ',
            '', ''
        ]);
        ws.mergeCells(`A${sigRow2.number}:E${sigRow2.number}`);
        ws.mergeCells(`H${sigRow2.number}:J${sigRow2.number}`);
        sigRow2.getCell(1).font = { name: 'Times New Roman', size: 11, bold: true };
        sigRow2.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        sigRow2.getCell(8).font = { name: 'Times New Roman', size: 11, bold: true };
        sigRow2.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };

        const sigRow3 = ws.addRow([
            '(Ký, ghi rõ họ tên)',
            '', '', '', '', '', '',
            '(Ký, ghi rõ họ tên)',
            '', ''
        ]);
        ws.mergeCells(`A${sigRow3.number}:E${sigRow3.number}`);
        ws.mergeCells(`H${sigRow3.number}:J${sigRow3.number}`);
        sigRow3.getCell(1).font = { name: 'Times New Roman', size: 10, italic: true };
        sigRow3.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        sigRow3.getCell(8).font = { name: 'Times New Roman', size: 10, italic: true };
        sigRow3.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };

        ws.addRow([]);
        ws.addRow([]);
        ws.addRow([]);

        const sigRowName = ws.addRow([
            '', '', '', '', '', '', '',
            userName,
            '', ''
        ]);
        ws.mergeCells(`H${sigRowName.number}:J${sigRowName.number}`);
        sigRowName.getCell(8).font = { name: 'Times New Roman', size: 11, bold: true };
        sigRowName.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };
    };

    // Helper lấy nội dung cho Cột (10) - Minh chứng của mẫu DMCV (iCPV): gộp link/file đính kèm và mô tả/ghi chú nội dung công việc
    const getIPCVProof = (t) => {
        if (!t) return '';
        const rawDesc = t.description || '';
        let desc = typeof rawDesc === 'string' ? rawDesc.trim() : String(rawDesc || '').trim();
        if (desc.includes('<') && desc.includes('>')) {
            desc = desc
                .replace(/<br\s*[/]?>/gi, '\n')
                .replace(/<\/p>/gi, '\n')
                .replace(/<[^>]*>/g, '')
                .replace(/&nbsp;/g, ' ')
                .trim();
        }
        const note = (t.notes || '').trim();
        let contentNote = '';
        if (desc && note) {
            contentNote = (desc.toLowerCase() === note.toLowerCase()) ? desc : `${desc}\n${note}`;
        } else {
            contentNote = desc || note || '';
        }

        const fileNames = (t.files && t.files.length > 0)
            ? t.files.map(f => f.fileName || f.name).filter(Boolean).join(', ')
            : '';

        if (fileNames && contentNote) {
            return `${contentNote}\n(Tệp: ${fileNames})`;
        }
        return contentNote || fileNames || '';
    };

    // Helper lấy ngày hoàn thành thực tế cho Cột (11) - Ghi chú của mẫu DMCV (iCPV)
    const getIPCVCompletedDate = (t) => {
        if (!t) return '';
        const compDateRaw = t.subtaskInfo?.completedAt || t.completedAt;
        if (compDateRaw) {
            return dayjs(compDateRaw).format('DD/MM/YYYY');
        }
        return '';
    };

    // Helper tạo trang Excel cho DMCV -> iCPV (DANH MỤC SẢN PHẨM CHUẨN) theo đúng mẫu ảnh
    const addIPCVSheet = (workbook, records, sheetName = 'DANH_MUC_SP_CHUAN') => {
        const ws = workbook.addWorksheet(sheetName, {
            pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 }
        });

        // 14 cột chuẩn theo mẫu ảnh
        ws.columns = [
            { key: 'col1', width: 6 },    // TT (1)
            { key: 'col2', width: 14 },   // Mã đơn vị * (2)
            { key: 'col3', width: 42 },   // Tên công việc * (3)
            { key: 'col4', width: 16 },   // Kết quả đầu ra * (4)
            { key: 'col5', width: 16 },   // Thời hạn hoàn thành * (5)
            { key: 'col6', width: 15 },   // Loại công việc * (6)
            { key: 'col7', width: 12 },   // Điểm chuẩn * (7)
            { key: 'col8', width: 14 },   // Hệ số độ khó * (8)
            { key: 'col9', width: 16 },   // Điểm quy đổi tối đa * (9)
            { key: 'col10', width: 35 },  // Minh chứng (10) - chứa mô tả/ghi chú nội dung công việc & link minh chứng
            { key: 'col11', width: 18 },  // Ghi chú (11) - ngày hoàn thành thực tế công việc
            { key: 'col12', width: 45 },  // Trục kết quả trọng tâm * (12)
            { key: 'col13', width: 14 },  // Trạng thái * (13)
            { key: 'col14', width: 16 },  // Kỳ đánh giá * (14)
        ];

        const thinBorder = {
            top: { style: 'thin', color: { argb: 'FF000000' } },
            left: { style: 'thin', color: { argb: 'FF000000' } },
            bottom: { style: 'thin', color: { argb: 'FF000000' } },
            right: { style: 'thin', color: { argb: 'FF000000' } }
        };

        const pinkHeaderFill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFFADBD8' } // Màu hồng nhạt pastel đúng theo mẫu
        };

        // Row 1: Tiêu đề DANH MỤC SẢN PHẨM CHUẨN
        ws.mergeCells('A1:N1');
        const r1 = ws.getRow(1);
        r1.height = 32;
        r1.getCell(1).value = 'DANH MỤC SẢN PHẨM CHUẨN';
        r1.getCell(1).font = { name: 'Times New Roman', size: 14, bold: true };
        r1.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

        // Row 2: Tiêu đề 14 cột
        const r2 = ws.addRow([
            'TT',
            'Mã đơn vị *',
            'Tên công việc *',
            'Kết quả đầu ra *',
            'Thời hạn hoàn thành *',
            'Loại công việc *',
            'Điểm chuẩn *',
            'Hệ số độ khó *',
            'Điểm quy đổi tối đa *',
            'Minh chứng',
            'Ghi chú',
            'Trục kết quả trọng tâm *',
            'Trạng thái *',
            'Kỳ đánh giá *'
        ]);
        r2.height = 34;
        for (let c = 1; c <= 14; c++) {
            const cell = r2.getCell(c);
            cell.font = { name: 'Times New Roman', size: 10, bold: true };
            cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
            cell.fill = pinkHeaderFill;
            cell.border = thinBorder;
        }

        // Row 3: Hàng đánh số (1) đến (14)
        const r3 = ws.addRow([
            '(1)', '(2)', '(3)', '(4)', '(5)', '(6)', '(7)',
            '(8)', '(9)', '(10)', '(11)', '(12)', '(13)', '(14)'
        ]);
        r3.height = 20;
        for (let c = 1; c <= 14; c++) {
            const cell = r3.getCell(c);
            cell.font = { name: 'Times New Roman', size: 9 };
            cell.alignment = { horizontal: 'center', vertical: 'middle' };
            cell.fill = pinkHeaderFill;
            cell.border = thinBorder;
        }

        // Điền dữ liệu các công việc
        let stt = 1;
        const evaluationPeriodStr = periodType === 'QUARTER' 
            ? `Quý ${selectedQuarter}/${selectedYear}`
            : periodType === 'MONTH'
            ? `Tháng ${selectedMonth}/${selectedYear}`
            : `Năm ${selectedYear}`;

        records.forEach(record => {
            const user = record.user || {};
            const deptCode = user.department?.departmentCode || 'H29.60.01';
            const details = record.details || [];

            details.forEach(t => {
                const title = t.subtaskInfo?.title ? `${t.title} (Việc con: ${t.subtaskInfo.title})` : (t.title || '');
                const output = t.outputResult || '';
                const deadlineRaw = t.subtaskInfo?.endDate || t.endDate;
                const deadline = deadlineRaw ? dayjs(deadlineRaw).format('D/M/YYYY') : '';
                const taskStartDate = t.subtaskInfo?.startDate || t.startDate;
                const isFromOct2026 = taskStartDate ? (new Date(taskStartDate) >= new Date('2026-10-01T00:00:00.000Z')) : true;
                const typeName = isFromOct2026 ? 'Thường xuyên' : (t.taskTypeName || (t.taskType === 'URGENT' ? 'Đột xuất' : 'Thường xuyên'));
                const base = isFromOct2026 ? 10 : (t.baseScore !== undefined ? Number(t.baseScore) : (t.taskType === 'URGENT' ? 12 : 10));
                const diff = formatDiffRate(t.difficultyRate);
                const maxS = t.maxPossibleScore !== undefined
                    ? String(t.maxPossibleScore).replace('.', ',')
                    : (base * (t.difficultyRate || 1.0)).toFixed(1).replace('.', ',');
                const proof = getIPCVProof(t);
                const compDateStr = getIPCVCompletedDate(t);
                const focusAxis = t.focusAxis || '';
                const status = 'Hoạt động';

                const row = ws.addRow([
                    stt++,
                    deptCode,
                    title,
                    output,
                    deadline,
                    typeName,
                    base,
                    diff,
                    maxS,
                    proof,
                    compDateStr,
                    focusAxis,
                    status,
                    evaluationPeriodStr
                ]);
                row.height = 28;

                row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(3).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
                row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
                row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(9).alignment = { horizontal: 'center', vertical: 'middle', bold: true };
                row.getCell(10).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
                row.getCell(11).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(12).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
                row.getCell(13).alignment = { horizontal: 'center', vertical: 'middle' };
                row.getCell(14).alignment = { horizontal: 'center', vertical: 'middle' };

                for (let c = 1; c <= 14; c++) {
                    const cell = row.getCell(c);
                    cell.font = { name: 'Times New Roman', size: 10, bold: c === 9 };
                    cell.border = thinBorder;
                }
            });
        });
    };

    // --- XUẤT EXCEL (ExcelJS định dạng kẻ ô, canh lề, màu sắc đầy đủ) ---
    const handleExportExcel = async () => {
        if (!recordsToRender || recordsToRender.length === 0) {
            message.warning("Chưa có dữ liệu để xuất Excel!");
            return;
        }

        const hideLoading = message.loading("Đang khởi tạo file Excel với định dạng kẻ ô và màu sắc...", 0);

        try {
            const workbook = new ExcelJS.Workbook();
            workbook.creator = "Trường Cao đẳng Bách khoa Nam Sài Gòn";
            workbook.created = new Date();

            if (reportType === 'IPCV') {
                addIPCVSheet(workbook, recordsToRender, 'DANH_MUC_SP_CHUAN');
                const safe = recordsToRender.length === 1 
                    ? removeVietnameseTones(recordsToRender[0].user?.name || '')
                    : 'TatCaCanBo';
                const fileName = `DMCV_iPCV_SanPhamChuan_${safe}_${periodType}_${selectedYear}.xlsx`;

                const buffer = await workbook.xlsx.writeBuffer();
                const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                a.click();
                window.URL.revokeObjectURL(url);
                hideLoading();
                message.success("Xuất file Excel DMCV → iCPV thành công!");
                return;
            }

            if (reportType === 'PL1B') {
                if (recordsToRender.length === 1) {
                    const rec = recordsToRender[0];
                    const pState = getEffectivePl1bState(rec.user, selectedUserId);
                    addPhuLuc1BSheet(workbook, rec, pState, 'Mau_01B', { periodLabel });
                    const safe = removeVietnameseTones(rec.user?.name || '');
                    const fileName = `Mau_01B_BanTuDanhGia_${safe}_${periodType}_${selectedYear}.xlsx`;

                    const buffer = await workbook.xlsx.writeBuffer();
                    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = fileName;
                    a.click();
                    window.URL.revokeObjectURL(url);
                } else {
                    recordsToRender.forEach((record, idx) => {
                        const pState = getEffectivePl1bState(record.user, idx);
                        let sName = (record.user?.name || `NV_${idx + 1}`).replace(/[\\/?*[\]:]/g, '').trim().slice(0, 25);
                        addPhuLuc1BSheet(workbook, record, pState, sName, { periodLabel });
                    });

                    const deptObj = departments.find(d => String(d._id) === String(selectedDept));
                    const safeDept = deptObj ? removeVietnameseTones(deptObj.departmentName) : 'DonVi';
                    const fileName = `Mau_01B_TatCaCanBo_${safeDept}_${periodType}_${selectedYear}.xlsx`;

                    const buffer = await workbook.xlsx.writeBuffer();
                    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = fileName;
                    a.click();
                    window.URL.revokeObjectURL(url);
                }

                hideLoading();
                message.success("Xuất file Excel Mẫu 01-B / Phụ lục 1B thành công!");
                return;
            }
            workbook.created = new Date();

            if (recordsToRender.length === 1) {
                const sheetName = reportType === 'PL3' ? 'Phu_Luc_3' : 'Phu_Luc_4';
                if (reportType === 'PL3') {
                    addPhuLuc3Sheet(workbook, recordsToRender[0], sheetName);
                } else {
                    addPhuLuc4Sheet(workbook, recordsToRender[0], sheetName);
                }
                const safe = removeVietnameseTones(recordsToRender[0].user?.name || '');
                const fileName = `${reportType === 'PL3' ? 'Phu_Luc_3_DanhMucSP' : 'Phu_Luc_4_BangTinhKPI'}_${safe}_${periodType}_${selectedYear}.xlsx`;

                const buffer = await workbook.xlsx.writeBuffer();
                const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                a.click();
                window.URL.revokeObjectURL(url);
            } else {
                // Xuất nhiều cán bộ: mỗi người 1 sheet
                const usedNames = new Set();
                recordsToRender.forEach((record, idx) => {
                    let sName = (record.user?.name || `NV_${idx + 1}`).replace(/[\\/?*[\]:]/g, '').trim().slice(0, 25);
                    if (usedNames.has(sName)) {
                        sName = `${sName.slice(0, 20)}_${idx + 1}`;
                    }
                    usedNames.add(sName);

                    if (reportType === 'PL3') {
                        addPhuLuc3Sheet(workbook, record, sName);
                    } else {
                        addPhuLuc4Sheet(workbook, record, sName);
                    }
                });

                const deptObj = departments.find(d => String(d._id) === String(selectedDept));
                const safeDept = deptObj ? removeVietnameseTones(deptObj.departmentName) : 'DonVi';
                const fileName = `${reportType === 'PL3' ? 'Phu_Luc_3_DanhMucSP' : 'Phu_Luc_4_BangTinhKPI'}_${safeDept}_TatCaCanBo_${periodType}_${selectedYear}.xlsx`;

                const buffer = await workbook.xlsx.writeBuffer();
                const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                a.click();
                window.URL.revokeObjectURL(url);
            }

            message.success("Xuất file Excel thành công!");
        } catch (error) {
            console.error("Lỗi xuất Excel:", error);
            message.error("Có lỗi xảy ra khi tạo file Excel!");
        } finally {
            hideLoading();
        }
    };

    // --- IN & XUẤT PDF VECTOR SẮC NÉT (Không qua ảnh canvas, không mất nội dung, không dính thanh menu) ---
    const printReportDocument = (isExportPdf = false) => {
        if (!reportPrintRef.current || recordsToRender.length === 0) return;

        let docTitle = '';
        if (recordsToRender.length === 1) {
            const userName = recordsToRender[0].user?.name || 'CanBo';
            const safe = removeVietnameseTones(userName);
            docTitle = reportType === 'PL1B'
                ? `Mau_01B_BanTuDanhGia_${safe}_${periodType}_${selectedYear}`
                : reportType === 'PL3' 
                ? `Phu_Luc_3_DanhMucSanPham_${safe}_${periodType}_${selectedYear}`
                : reportType === 'IPCV'
                ? `DMCV_iPCV_SanPhamChuan_${safe}_${periodType}_${selectedYear}`
                : `Phu_Luc_4_BangTinhDiemKPI_${safe}_${periodType}_${selectedYear}`;
        } else {
            const deptObj = departments.find(d => String(d._id) === String(selectedDept));
            const safeDept = deptObj ? removeVietnameseTones(deptObj.departmentName) : 'DonVi';
            docTitle = reportType === 'PL1B'
                ? `Mau_01B_TatCaCanBo_${safeDept}_${periodType}_${selectedYear}`
                : reportType === 'PL3' 
                ? `Phu_Luc_3_TatCaCanBo_${safeDept}_${periodType}_${selectedYear}`
                : reportType === 'IPCV'
                ? `DMCV_iPCV_TatCaCanBo_${safeDept}_${periodType}_${selectedYear}`
                : `Phu_Luc_4_TatCaCanBo_${safeDept}_${periodType}_${selectedYear}`;
        }

        const orientation = (reportType === 'PL4' || reportType === 'IPCV') ? 'landscape' : 'portrait';

        // Tạo iframe độc lập chỉ chứa nội dung văn bản để in
        let iframe = document.getElementById('report-print-iframe');
        if (iframe) {
            document.body.removeChild(iframe);
        }
        iframe = document.createElement('iframe');
        iframe.id = 'report-print-iframe';
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);

        // Tạo bản sao tài liệu văn bản sạch để in (loại bỏ hoàn toàn toolbar, button, input form)
        const clone = reportPrintRef.current.cloneNode(true);
        clone.querySelectorAll('.print\\:hidden, .no-print, button, .ant-btn, .ant-alert').forEach(el => el.remove());
        clone.querySelectorAll('input').forEach(input => {
            const textVal = input.value || '';
            const textNode = document.createTextNode(textVal);
            input.parentNode.replaceChild(textNode, input);
        });
        const contentHtml = clone.innerHTML;

        const iframeDoc = iframe.contentWindow.document;
        iframeDoc.open();
        iframeDoc.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8" />
                <title>${docTitle}</title>
                <style>
                    @page {
                        size: A4 ${orientation};
                        margin: 8mm 10mm;
                    }
                    * {
                        box-sizing: border-box;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    body {
                        font-family: "Times New Roman", Times, serif;
                        font-size: 13px;
                        line-height: 1.35;
                        color: #000;
                        margin: 0;
                        padding: 0;
                        background: #fff;
                    }
                    table {
                        width: 100% !important;
                        min-width: 0 !important;
                        max-width: 100% !important;
                        border-collapse: collapse;
                        border: 1px solid #000;
                        font-size: 12px;
                    }
                    th, td {
                        border: 1px solid #000;
                        padding: 4px 5px;
                        word-break: break-word;
                    }
                    table.pl1b-info-table,
                    table.pl1b-info-table th,
                    table.pl1b-info-table td {
                        border: none !important;
                        padding: 2px 4px !important;
                    }
                    .overflow-x-auto {
                        overflow: visible !important;
                    }
                    th {
                        font-weight: bold;
                        text-align: center;
                    }
                    tr {
                        page-break-inside: avoid;
                    }
                    .text-center { text-align: center; }
                    .text-right { text-align: right; }
                    .text-left { text-align: left; }
                    .font-bold { font-weight: bold; }
                    .font-semibold { font-weight: 600; }
                    .font-medium { font-weight: 500; }
                    .italic { font-style: italic; }
                    .underline { text-decoration: underline; }
                    .uppercase { text-transform: uppercase; }
                    .bg-\\[\\#fadbd8\\] { background-color: #fadbd8 !important; }
                    .bg-\\[\\#ffeb3b\\] { background-color: #ffeb3b !important; }
                    .bg-gray-50 { background-color: #f9fafb !important; }
                    .text-blue-900 { color: #1e3a8a !important; }
                    .text-red-600 { color: #dc2626 !important; }
                    .text-black { color: #000 !important; }
                    .flex { display: flex; }
                    .justify-between { justify-content: space-between; }
                    .items-start { align-items: flex-start; }
                    .items-center { align-items: center; }
                    .justify-center { justify-content: center; }
                    .w-5\\/12 { width: 41.666667%; }
                    .w-6\\/12 { width: 50%; }
                    .w-full { width: 100%; }
                    .my-2 { margin-top: 8px; margin-bottom: 8px; }
                    .my-3 { margin-top: 12px; margin-bottom: 12px; }
                    .mb-1 { margin-bottom: 4px; }
                    .mt-0\\.5 { margin-top: 2px; }
                    .mt-6 { margin-top: 24px; }
                    .pt-2 { padding-top: 8px; }
                    .py-1 { padding-top: 4px; padding-bottom: 4px; }
                    .h-20 { height: 75px; }
                    .h-24 { height: 90px; }
                    .max-h-16 { max-height: 64px; }
                    .max-w-\\[160px\\] { max-width: 160px; }
                    .object-contain { object-fit: contain; }
                    .mix-blend-multiply { mix-blend-mode: multiply; }
                    .pointer-events-none { pointer-events: none; }
                    .page-break {
                        page-break-after: always;
                        break-after: page;
                    }
                    .screen-only, .print\\:hidden, .no-print, input, button {
                        display: none !important;
                    }
                    .print-only {
                        display: inline !important;
                    }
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
                content: 'Tại hộp thoại in, vui lòng chọn Máy in là "Lưu dưới dạng PDF" (Save as PDF) để xuất file PDF vector sắc nét.',
                duration: 6,
                key: 'pdf_export_tip'
            });
        }

        setTimeout(() => {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
        }, 700);
    };

    // --- IN TRỰC TIẾP ---
    const handlePrintDirect = () => {
        printReportDocument(false);
    };

    // --- XUẤT PDF CHUẨN 300 DPI ---
    const handleExportPdf = async () => {
        const printElement = reportPrintRef.current;
        if (!printElement) {
            printReportDocument(true);
            return;
        }

        try {
            setIsExportingPdf(true);
            message.loading({ content: 'Đang tạo file PDF chất lượng cao (300 DPI)...', key: 'pdf_task_report' });

            const html2pdfModule = await import('html2pdf.js');
            const html2pdf = html2pdfModule.default || html2pdfModule;

            const isLandscape = reportType === 'PL4' || reportType === 'IPCV';
            const fileName = `Bao_cao_danh_gia_cong_viec_${reportType}_${dayjs().format('YYYYMMDD_HHmm')}.pdf`;

            // Tạo bản sao sạch (clean clone) loại bỏ toàn bộ phần tử linh tinh và ép đúng chiều rộng trang A4
            const clone = printElement.cloneNode(true);
            const targetPdfWidth = isLandscape ? 1060 : 730;
            clone.style.width = `${targetPdfWidth}px`;
            clone.style.maxWidth = '100%';
            clone.style.margin = '0 auto';
            clone.style.boxSizing = 'border-box';
            clone.querySelectorAll('.overflow-x-auto').forEach(el => {
                el.style.overflow = 'visible';
                el.style.width = '100%';
            });
            clone.querySelectorAll('table').forEach(tbl => {
                tbl.style.width = '100%';
                tbl.style.minWidth = '0';
                tbl.style.maxWidth = '100%';
            });
            clone.querySelectorAll('.print\\:hidden, .no-print, button, .ant-btn, .ant-alert').forEach(el => el.remove());
            clone.querySelectorAll('input').forEach(input => {
                const textVal = input.value || '';
                const textNode = document.createTextNode(textVal);
                input.parentNode.replaceChild(textNode, input);
            });

            const opt = {
                margin: [6, 6, 6, 6],
                filename: fileName,
                image: { type: 'jpeg', quality: 1.0 },
                enableLinks: true,
                html2canvas: {
                    scale: 3.5, // 3.5x scale (~336 DPI chuẩn in ấn sắc nét cao, chống vỡ/nhòe chữ)
                    dpi: 300,
                    letterRendering: true,
                    useCORS: true,
                    logging: false,
                    scrollY: 0,
                    scrollX: 0,
                    windowWidth: targetPdfWidth + 24,
                    backgroundColor: '#ffffff',
                },
                jsPDF: {
                    unit: 'mm',
                    format: 'a4',
                    orientation: isLandscape ? 'landscape' : 'portrait',
                    compress: true,
                },
                pagebreak: {
                    mode: ['avoid-all', 'css', 'legacy'],
                    avoid: ['tr', 'tbody', '.single-report-sheet']
                }
            };

            await html2pdf().set(opt).from(clone).save();
            message.success({ content: 'Xuất file PDF chất lượng cao (300 DPI) thành công!', key: 'pdf_task_report' });
        } catch (err) {
            console.warn('html2pdf fallback sang in trình duyệt:', err);
            printReportDocument(true);
        } finally {
            setIsExportingPdf(false);
        }
    };

    const renderReportSheet = (record, recIdx, isLast) => {
        const user = record.user || {};
        const userName = user.name || '....................';
        const userPosition = user.position?.positionName || 'Chuyên viên';
        const details = record.details || [];
        const isTaskEarly = (t) => {
            const deadlineRaw = t.subtaskInfo?.endDate || t.endDate;
            const compDateRaw = t.subtaskInfo?.completedAt || t.completedAt;
            if (t.isLate || t.isOverdue || (t.workingDaysLate && t.workingDaysLate > 0) || (t.daysLate && t.daysLate > 0) || (Boolean(compDateRaw) && t.isOnTime === false)) {
                return false;
            }
            if (compDateRaw && deadlineRaw) {
                const compDay = dayjs(compDateRaw).format('YYYY-MM-DD');
                const endDay = dayjs(deadlineRaw).format('YYYY-MM-DD');
                if (compDay > endDay) return false;
                if (compDay < endDay) return true;
            }
            return Boolean(t.isExceeded && compDateRaw);
        };
        const totalExceeded = details.filter(t => isTaskEarly(t)).length;
        const totalBonus = details.reduce((acc, t) => acc + (t.bonusScore ? Number(t.bonusScore) : 0), 0);

        // Lấy chữ ký cá nhân nếu đã cài đặt tại /signature/settings
        const userFromList = users.find(u => String(u._id) === String(user._id));
        const effectiveSignature = user.signature?.fileId 
            ? user.signature 
            : (userFromList?.signature?.fileId 
                ? userFromList.signature 
                : (String(user._id) === String(currentUserId) ? currentUserObj?.signature : null));

        if (reportType === 'PL1B') {
            const pState = getEffectivePl1bState(user, recIdx);
            const isLockedForUser = pState?.status === 'APPROVED' && !isManagerOrAdmin;
            return (
                <div 
                    key={user._id || recIdx}
                    className={`single-report-sheet ${!isLast ? 'mb-10 pb-10 border-b-2 border-dashed border-gray-300 print:mb-0 print:pb-0 print:border-none' : ''}`}
                    style={{ breakAfter: isLast ? 'auto' : 'page', pageBreakAfter: isLast ? 'auto' : 'always' }}
                >
                    <PhuLuc1BReport
                        record={record}
                        periodLabel={periodLabel}
                        pl1bState={pState}
                        onChangeState={(st) => handleUpdatePl1bStateForUser(user._id || recIdx, st)}
                        onSelectAllMax={() => handleSelectAllMaxForUser(user._id || recIdx, pState)}
                        onResetScores={() => handleResetScoresForUser(user._id || recIdx, pState)}
                        effectiveSignature={effectiveSignature}
                        isPrintView={false}
                        isLockedForUser={isLockedForUser}
                    />
                </div>
            );
        }

        return (
            <div 
                key={user._id || recIdx}
                className={`single-report-sheet ${!isLast ? 'mb-10 pb-10 border-b-2 border-dashed border-gray-300 print:mb-0 print:pb-0 print:border-none' : ''}`}
                style={{ breakAfter: isLast ? 'auto' : 'page', pageBreakAfter: isLast ? 'auto' : 'always' }}
            >
                {/* Nhãn phụ lục góc trên cùng bên phải */}
                <div className="text-right text-xs font-bold italic mb-1">
                    {reportType === 'IPCV' ? 'Mẫu iCPV' : reportType === 'PL3' ? 'Phụ lục 3' : 'Phụ lục 4'}
                </div>

                {/* Header Cơ quan & Quốc hiệu chuẩn thể thức */}
                <div className="flex justify-between items-start pb-2">
                    <div className="text-center w-5/12">
                        <div className="text-xs uppercase">ỦY BAN NHÂN DÂN</div>
                        <div className="text-xs uppercase">THÀNH PHỐ HỒ CHÍ MINH</div>
                        <div className="text-xs font-bold uppercase">TRƯỜNG CAO ĐẲNG BÁCH KHOA</div>
                        <div className="text-xs font-bold uppercase underline">NAM SÀI GÒN</div>
                    </div>
                    <div className="text-center w-6/12">
                        <div className="text-xs font-bold uppercase">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                        <div className="text-xs font-bold underline">Độc lập - Tự do - Hạnh phúc</div>
                    </div>
                </div>

                {/* Tiêu đề Báo cáo */}
                <div className="text-center py-4">
                    <h2 className="text-base sm:text-lg font-bold uppercase tracking-wide !mb-1">
                        {reportType === 'IPCV'
                            ? 'DANH MỤC SẢN PHẨM CHUẨN'
                            : reportType === 'PL3' 
                                ? 'DANH MỤC SẢN PHẨM CÔNG VIỆC CỦA CÁ NHÂN' 
                                : 'BẢNG TÍNH ĐIỂM KPI CỦA CÁ NHÂN'
                        }
                    </h2>
                    <div className="font-bold text-sm tracking-wider uppercase">{periodLabel}</div>
                </div>

                {/* Thông tin cá nhân */}
                <div className="space-y-1 pb-3 text-xs sm:text-sm">
                    <div>
                        <span className="inline-block w-24 font-normal">Họ và tên:</span>
                        <span className="font-bold uppercase">{userName}</span>
                    </div>
                    <div>
                        <span className="inline-block w-24 font-normal">Chức vụ:</span>
                        <span>{userPosition}</span>
                    </div>
                    {reportType === 'IPCV' && (
                        <div>
                            <span className="inline-block w-24 font-normal">Mã đơn vị:</span>
                            <span className="font-bold text-blue-800">{user.department?.departmentCode || 'H29.60.01'}</span>
                            {user.department?.departmentName && (
                                <span className="text-gray-600 ml-2">({user.department.departmentName})</span>
                            )}
                        </div>
                    )}
                </div>

                {/* BẢNG NỘI DUNG: PHỤ LỤC 3 (Đúng chuẩn 9 cột theo ảnh) */}
                {reportType === 'PL3' && (
                    <div className="my-2">
                        <table className="w-full border-collapse border border-black text-xs">
                            <thead>
                                <tr className="text-center font-bold">
                                    <th className="border border-black p-1.5 w-8">TT</th>
                                    <th className="border border-black p-1.5 min-w-[170px]">Tên công việc</th>
                                    <th className="border border-black p-1.5 w-28">Kết quả<br/>đầu ra</th>
                                    <th className="border border-black p-1.5 w-24">Thời hạn<br/>hoàn thành</th>
                                    <th className="border border-black p-1.5 w-24">Loại công<br/>việc</th>
                                    <th className="border border-black p-1.5 w-16">Điểm<br/>chuẩn</th>
                                    <th className="border border-black p-1.5 w-16">Hệ số độ<br/>khó</th>
                                    <th className="border border-black p-1.5 w-20">Điểm quy đổi<br/>tối đa</th>
                                    <th className="border border-black p-1.5 min-w-[140px]">
                                        Minh chứng/thể hiện số liệu kết quả đối với các nhiệm vụ vượt tiến độ
                                    </th>
                                </tr>
                                <tr className="text-center text-[11px] font-normal bg-gray-50">
                                    <th className="border border-black p-0.5">(1)</th>
                                    <th className="border border-black p-0.5">(2)</th>
                                    <th className="border border-black p-0.5">(3)</th>
                                    <th className="border border-black p-0.5">(4)</th>
                                    <th className="border border-black p-0.5">(5)</th>
                                    <th className="border border-black p-0.5">(6)</th>
                                    <th className="border border-black p-0.5">(7)</th>
                                    <th className="border border-black p-0.5">(8)</th>
                                    <th className="border border-black p-0.5">(9)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {details.length > 0 ? (
                                    details.map((t, idx) => {
                                        const taskStartDate = t.subtaskInfo?.startDate || t.startDate;
                                        const isFromOct2026 = taskStartDate ? (new Date(taskStartDate) >= new Date('2026-10-01T00:00:00.000Z')) : true;
                                        const base = isFromOct2026 ? 10 : (t.baseScore !== undefined ? t.baseScore : (t.taskType === 'URGENT' ? 12 : 10));
                                        const diff = t.difficultyRate !== undefined ? t.difficultyRate : 1.0;
                                        const maxS = Number((base * diff).toFixed(2));
                                        const typeName = isFromOct2026 ? 'Thường xuyên' : (t.taskType === 'URGENT' || t.priority === 'URGENT' || t.priority === 'FLASH' ? 'Đột xuất' : 'Thường xuyên');
                                        const output = t.outputResult || (t.description ? t.description.slice(0, 50) : 'Hoàn thành');
                                        const deadlineRaw = t.subtaskInfo?.endDate || t.endDate;
                                        const compDateRaw = t.subtaskInfo?.completedAt || t.completedAt;
                                        const deadline = deadlineRaw ? dayjs(deadlineRaw).format('DD/MM/YYYY') : '';
                                        const compDate = compDateRaw;
                                        const compDay = compDateRaw ? dayjs(compDateRaw).format('YYYY-MM-DD') : '';
                                        const endDay = deadlineRaw ? dayjs(deadlineRaw).format('YYYY-MM-DD') : '';
                                        const todayDay = dayjs().format('YYYY-MM-DD');

                                        let isOverdueOrLate = false;
                                        if (compDay && endDay) {
                                            if (compDay > endDay) {
                                                isOverdueOrLate = true;
                                            }
                                        } else if (!compDay && endDay) {
                                            if (todayDay > endDay) {
                                                isOverdueOrLate = true;
                                            }
                                        }
                                        if (t.isLate || t.isOverdue || (t.workingDaysLate && t.workingDaysLate > 0) || (t.daysLate && t.daysLate > 0) || (Boolean(compDay) && t.isOnTime === false)) {
                                            isOverdueOrLate = true;
                                        }

                                        // Xác định hoàn thành trước hạn / vượt tiến độ:
                                        // TUYỆT ĐỐI chỉ tính trước hạn khi KHÔNG bị trễ/quá hạn
                                        let isTaskEarlyOrExceeded = false;
                                        if (!isOverdueOrLate && compDay && endDay) {
                                            if (compDay < endDay || Boolean(t.isExceeded)) {
                                                isTaskEarlyOrExceeded = true;
                                            }
                                        }

                                        // Cột (9):
                                        // - Nếu trễ hạn: Ghi "Hoàn thành trễ hạn (ngày hoàn thành)"
                                        // - Nếu quá hạn chưa xong: Ghi "Quá hạn"
                                        // - Nếu trước hạn: Ghi "Hoàn thành trước hạn (ngày hoàn thành)"
                                        // - Nếu đúng hạn (compDay === endDay): Để trống
                                        let proof = '';
                                        if (compDate && isOverdueOrLate) {
                                            proof = `Hoàn thành trễ hạn (${dayjs(compDate).format('DD/MM/YYYY')})`;
                                        } else if (!compDate && isOverdueOrLate) {
                                            proof = 'Quá hạn';
                                        } else if (isTaskEarlyOrExceeded) {
                                            const compDateStr = compDate ? dayjs(compDate).format('DD/MM/YYYY') : '';
                                            proof = compDateStr ? `Hoàn thành trước hạn (${compDateStr})` : 'Hoàn thành trước hạn';
                                        } else {
                                            proof = '';
                                        }

                                        return (
                                            <tr key={idx} className="hover:bg-gray-50">
                                                <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                                                <td className="border border-black p-1.5 font-medium">
                                                    <div>{t.title}</div>
                                                    {t.subtaskInfo?.title && (
                                                        <div className="text-[11px] text-blue-700 italic mt-0.5">
                                                            (Việc con: {t.subtaskInfo.title})
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="border border-black p-1.5">{output}</td>
                                                <td 
                                                    className={`border border-black p-1.5 text-center ${isOverdueOrLate ? 'text-red-600 font-bold' : ''}`}
                                                    style={isOverdueOrLate ? { color: '#dc2626', fontWeight: 'bold' } : {}}
                                                >
                                                    {deadline}
                                                </td>
                                                <td className="border border-black p-1.5 text-center">{typeName}</td>
                                                <td className="border border-black p-1.5 text-center">{base}</td>
                                                <td className="border border-black p-1.5 text-center font-medium">{formatDiffRate(diff)}</td>
                                                <td className="border border-black p-1.5 text-center font-semibold">{maxS}</td>
                                                <td 
                                                    className={`border border-black p-1.5 text-center text-xs ${isOverdueOrLate ? 'text-red-600 font-semibold' : ''} ${isTaskEarlyOrExceeded ? 'font-bold text-gray-900' : ''}`}
                                                    style={isOverdueOrLate ? { color: '#dc2626', fontWeight: '600' } : {}}
                                                >
                                                    {proof}
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={9} className="border border-black p-4 text-center italic text-gray-500">
                                            Không có sản phẩm, công việc nào trong kỳ đánh giá này.
                                        </td>
                                    </tr>
                                )}

                                {/* 3 dòng chân bảng Phụ lục 3 chuẩn theo ảnh */}
                                <tr className="font-semibold italic">
                                    <td colSpan={2} className="border border-black p-1.5">
                                        Tổng số nhiệm vụ thực hiện trong quý
                                    </td>
                                    <td className="border border-black p-1.5 text-center not-italic font-bold">
                                        {details.length}
                                    </td>
                                    <td colSpan={6} className="border border-black p-1.5"></td>
                                </tr>
                                <tr className="font-semibold italic">
                                    <td colSpan={2} className="border border-black p-1.5">
                                        Tổng số nhiệm vụ vượt tiến độ/chất lượng
                                    </td>
                                    <td className="border border-black p-1.5 text-center not-italic font-bold">
                                        {totalExceeded > 0 ? totalExceeded : '....'}
                                    </td>
                                    <td colSpan={6} className="border border-black p-1.5"></td>
                                </tr>
                                <tr className="font-semibold italic">
                                    <td colSpan={2} className="border border-black p-1.5">
                                        Tổng số điểm thưởng được đề xuất trong các nhiệm vụ vượt tiến độ/đạt chất lượng
                                    </td>
                                    <td className="border border-black p-1.5 text-center not-italic font-bold">
                                        {totalBonus > 0 ? `+${totalBonus}đ` : '....'}
                                    </td>
                                    <td colSpan={6} className="border border-black p-1.5"></td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                )}

                {/* BẢNG NỘI DUNG: PHỤ LỤC 4 (Đúng chuẩn 10 cột theo ảnh) */}
                {reportType === 'PL4' && (() => {
                    let sumMax = 0;
                    let sumActual = 0;

                    const computedRows = details.map((t, idx) => {
                        const isDone = (t.subtaskInfo ? t.subtaskInfo.status === 'DONE' : t.status === 'DONE');
                        let isPending = false;
                        if (t.isPendingWithinDeadline !== undefined) {
                            isPending = Boolean(t.isPendingWithinDeadline);
                        } else if (!isDone) {
                            const deadlineStr = t.subtaskInfo?.endDate || t.endDate;
                            if (!deadlineStr) {
                                isPending = true;
                            } else {
                                const deadline = new Date(deadlineStr);
                                deadline.setHours(23, 59, 59, 999);
                                isPending = (new Date().getTime() <= deadline.getTime());
                            }
                        }

                        const taskStartDate = t.subtaskInfo?.startDate || t.startDate;
                        const isFromOct2026 = taskStartDate ? (new Date(taskStartDate) >= new Date('2026-10-01T00:00:00.000Z')) : true;
                        const base = isFromOct2026 ? 10 : (t.baseScore !== undefined ? t.baseScore : (t.taskType === 'URGENT' ? 12 : 10));
                        const diff = t.difficultyRate !== undefined ? t.difficultyRate : 1.0;
                        const maxS = Number((base * diff).toFixed(2));

                        let prog = null;
                        let qual = null;
                        let exec = null;
                        let act = null;

                        if (!isPending) {
                            prog = t.progressRate !== undefined && t.progressRate !== null 
                                ? t.progressRate 
                                : (isDone ? (t.isOnTime ? 100 : 80) : 0);
                            qual = t.qualityRate !== undefined && t.qualityRate !== null 
                                ? t.qualityRate 
                                : (isDone ? 100 : (isFromOct2026 ? 0 : 60));
                            exec = Number((base * (0.3 * (prog / 100) + 0.7 * (qual / 100))).toFixed(2));
                            act = Number((exec * diff).toFixed(2));

                            sumMax += maxS;
                            sumActual += act;
                        }

                        return { t, idx, base, diff, maxS, prog, qual, exec, act, isPending };
                    });

                    const valA = Number(sumMax.toFixed(2));
                    const valB = Number(sumActual.toFixed(2));
                    const kpi70 = valA > 0 ? Number(Math.min(70, (valB / valA) * 70).toFixed(1)) : 0;

                    return (
                        <div className="my-2">
                            <table className="w-full border-collapse border border-black text-xs">
                                <thead>
                                    <tr className="text-center font-bold">
                                        <th className="border border-black p-1.5 w-8">TT</th>
                                        <th className="border border-black p-1.5 min-w-[170px]">Tên công việc</th>
                                        <th className="border border-black p-1 w-14">Điểm<br/>chuẩn</th>
                                        <th className="border border-black p-1 w-16">Hệ số độ<br/>khó</th>
                                        <th className="border border-black p-1 w-16">Điểm quy<br/>đổi tối đa</th>
                                        <th className="border border-black p-1 w-14">Tiến độ<br/>%</th>
                                        <th className="border border-black p-1 w-14">Kết quả<br/>%</th>
                                        <th className="border border-black p-1 w-16">Điểm<br/>thực hiện</th>
                                        <th className="border border-black p-1 w-16">Điểm<br/>quy đổi<br/>thực tế</th>
                                        <th className="border border-black p-1 w-24">
                                            Công việc vượt yêu cầu về tiến độ/ chất lượng (đánh dấu X)
                                        </th>
                                    </tr>
                                    <tr className="text-center text-[11px] font-normal bg-gray-50">
                                        <th className="border border-black p-0.5">(1)</th>
                                        <th className="border border-black p-0.5">(2)</th>
                                        <th className="border border-black p-0.5">(3)</th>
                                        <th className="border border-black p-0.5">(4)</th>
                                        <th className="border border-black p-0.5">(5)</th>
                                        <th className="border border-black p-0.5">(6)</th>
                                        <th className="border border-black p-0.5">(7)</th>
                                        <th className="border border-black p-0.5">(8)</th>
                                        <th className="border border-black p-0.5">(9)</th>
                                        <th className="border border-black p-0.5">(10)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {computedRows.length > 0 ? (
                                        computedRows.map(({ t, idx, base, diff, maxS, prog, qual, exec, act, isPending }) => (
                                            <tr key={idx} className="hover:bg-gray-50">
                                                <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                                                <td className="border border-black p-1.5 font-medium">
                                                    <div>{t.title}</div>
                                                    {t.subtaskInfo?.title && (
                                                        <div className="text-[11px] text-blue-700 italic mt-0.5">
                                                            (Việc con: {t.subtaskInfo.title})
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="border border-black p-1 text-center">{base}</td>
                                                <td className="border border-black p-1 text-center font-medium">{formatDiffRate(diff)}</td>
                                                <td className="border border-black p-1 text-center font-semibold">{maxS}</td>
                                                <td className="border border-black p-1 text-center">{prog !== null ? `${prog}%` : ''}</td>
                                                <td className="border border-black p-0.5 text-center">
                                                    {(!isPending && canEditQualityRate) ? (
                                                        <>
                                                            <span className="screen-only">
                                                                <Tooltip title={t.evaluation?.evaluatedBy ? `Người đánh giá: ${t.evaluation.evaluatedBy.name || t.evaluation.evaluatedBy.email}${t.evaluation.evaluatedAt ? ` (${dayjs(t.evaluation.evaluatedAt).format('DD/MM/YYYY HH:mm')})` : ''}` : undefined}>
                                                                    <Select
                                                                        value={qual !== null ? qual : undefined}
                                                                        placeholder="Chọn mức"
                                                                        size="small"
                                                                        bordered={false}
                                                                        className="w-full text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded"
                                                                        onChange={(newVal) => handleUpdateQualityRate(t, newVal)}
                                                                        options={[
                                                                            { value: 100, label: '⭐ 100% - Bảo đảm đúng chủ trương, yêu cầu, chấp nhận ngay', display: '100%' },
                                                                            { value: 75, label: '🔹 75% - Cơ bản đáp ứng yêu cầu, chỉnh sửa nhỏ không ảnh hưởng cốt lõi', display: '75%' },
                                                                            { value: 50, label: '🔸 50% - Chưa đáp ứng đầy đủ, phải chỉnh sửa nội dung cơ bản', display: '50%' },
                                                                            { value: 25, label: '⚠️ 25% - Sai sót nghiêm trọng, phải sửa cơ bản hoặc làm lại', display: '25%' },
                                                                            { value: 0, label: '❌ 0% - Không bảo đảm yêu cầu, sai chủ trương/quan điểm', display: '0%' },
                                                                        ]}
                                                                        optionRender={(option) => (
                                                                            <div className="py-0.5 text-xs">
                                                                                {option.data.label}
                                                                            </div>
                                                                        )}
                                                                        labelRender={(props) => (
                                                                            <span className="font-bold text-blue-800 text-xs">
                                                                                {props.value !== undefined && props.value !== null ? `${props.value}%` : ''}
                                                                            </span>
                                                                        )}
                                                                        popupMatchSelectWidth={420}
                                                                    />
                                                                </Tooltip>
                                                            </span>
                                                            <span className="print-only">
                                                                {qual !== null ? `${qual}%` : ''}
                                                            </span>
                                                        </>
                                                    ) : (
                                                        <Tooltip title={t.evaluation?.evaluatedBy ? `Người đánh giá: ${t.evaluation.evaluatedBy.name || t.evaluation.evaluatedBy.email}${t.evaluation.evaluatedAt ? ` (${dayjs(t.evaluation.evaluatedAt).format('DD/MM/YYYY HH:mm')})` : ''}` : undefined}>
                                                            <span>{qual !== null ? `${qual}%` : ''}</span>
                                                        </Tooltip>
                                                    )}
                                                </td>
                                                <td className="border border-black p-1 text-center font-medium">{exec !== null ? exec : ''}</td>
                                                <td className="border border-black p-1 text-center font-bold text-blue-900">{act !== null ? act : ''}</td>
                                                <td className="border border-black p-1 text-center font-bold text-red-600">
                                                    {!isPending && t.isExceeded ? 'X' : ''}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={10} className="border border-black p-4 text-center italic text-gray-500">
                                                Không có công việc nào hoàn thành trong kỳ đánh giá này.
                                            </td>
                                        </tr>
                                    )}

                                    {/* 4 dòng tổng kết chân bảng chuẩn Phụ lục 4 */}
                                    <tr className="font-semibold text-xs">
                                        <td colSpan={4} className="border border-black p-1.5 text-right italic font-bold">
                                            Điểm giá trị A
                                        </td>
                                        <td className="border border-black p-1.5 text-center font-bold bg-[#ffeb3b] text-black">
                                            {valA}
                                        </td>
                                        <td colSpan={3} className="border border-black p-1.5 text-right italic font-bold">
                                            Điểm giá trị B
                                        </td>
                                        <td className="border border-black p-1.5 text-center font-bold bg-[#ffeb3b] text-black">
                                            {valB}
                                        </td>
                                        <td className="border border-black p-1.5"></td>
                                    </tr>
                                    <tr className="font-bold text-xs bg-[#ffeb3b] text-black">
                                        <td className="border border-black p-1 text-center">III</td>
                                        <td colSpan={4} className="border border-black p-1">
                                            Điểm KPI theo kết quả thực hiện nhiệm vụ = (B/A) × 70 điểm:
                                        </td>
                                        <td colSpan={2} className="border border-black p-1 text-center text-sm font-extrabold text-blue-900">
                                            {kpi70}
                                        </td>
                                        <td colSpan={3} className="border border-black p-1 text-[11px] font-normal italic">
                                            (Nếu B &gt; A thì KPI đạt tối đa 70 điểm)
                                        </td>
                                    </tr>
                                    <tr className="italic font-semibold text-xs">
                                        <td colSpan={2} className="border border-black p-1.5">
                                            Tổng số nhiệm vụ vượt tiến độ và đạt yêu cầu chất lượng
                                        </td>
                                        <td className="border border-black p-1.5 text-center not-italic font-bold">
                                            {totalExceeded > 0 ? totalExceeded : '....'}
                                        </td>
                                        <td colSpan={7} className="border border-black p-1"></td>
                                    </tr>
                                    <tr className="italic font-semibold text-xs">
                                        <td colSpan={2} className="border border-black p-1.5">
                                            Tổng số điểm thưởng được đề xuất trong các nhiệm vụ vượt tiến độ/đạt chất lượng
                                        </td>
                                        <td className="border border-black p-1.5 text-center not-italic font-bold">
                                            {totalBonus > 0 ? `+${totalBonus}đ` : '....'}
                                        </td>
                                        <td colSpan={7} className="border border-black p-1"></td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    );
                })()}

                {/* BẢNG NỘI DUNG: DMCV -> iPCV (DANH MỤC SẢN PHẨM CHUẨN - 14 CỘT) */}
                {reportType === 'IPCV' && (
                    <div className="my-2 overflow-x-auto">
                        <table className="w-full border-collapse border border-black text-xs">
                            <thead>
                                <tr className="text-center font-bold bg-[#fadbd8]">
                                    <th colSpan={14} className="border border-black p-2 text-sm uppercase">
                                        DANH MỤC SẢN PHẨM CHUẨN
                                    </th>
                                </tr>
                                <tr className="text-center font-bold bg-[#fadbd8]">
                                    <th className="border border-black p-1 w-7">TT</th>
                                    <th className="border border-black p-1 w-20">Mã đơn vị *</th>
                                    <th className="border border-black p-1 min-w-[170px]">Tên công việc *</th>
                                    <th className="border border-black p-1 w-24">Kết quả đầu ra *</th>
                                    <th className="border border-black p-1 w-20">Thời hạn hoàn thành *</th>
                                    <th className="border border-black p-1 w-20">Loại công việc *</th>
                                    <th className="border border-black p-1 w-12">Điểm chuẩn *</th>
                                    <th className="border border-black p-1 w-14">Hệ số độ khó *</th>
                                    <th className="border border-black p-1 w-16">Điểm quy đổi tối đa *</th>
                                    <th className="border border-black p-1 min-w-[110px]">Minh chứng</th>
                                    <th className="border border-black p-1 min-w-[140px]">Ghi chú</th>
                                    <th className="border border-black p-1 min-w-[160px]">Trục kết quả trọng tâm *</th>
                                    <th className="border border-black p-1 w-16">Trạng thái *</th>
                                    <th className="border border-black p-1 w-20">Kỳ đánh giá *</th>
                                </tr>
                                <tr className="text-center text-[11px] font-normal bg-[#fadbd8]">
                                    <th className="border border-black p-0.5">(1)</th>
                                    <th className="border border-black p-0.5">(2)</th>
                                    <th className="border border-black p-0.5">(3)</th>
                                    <th className="border border-black p-0.5">(4)</th>
                                    <th className="border border-black p-0.5">(5)</th>
                                    <th className="border border-black p-0.5">(6)</th>
                                    <th className="border border-black p-0.5">(7)</th>
                                    <th className="border border-black p-0.5">(8)</th>
                                    <th className="border border-black p-0.5">(9)</th>
                                    <th className="border border-black p-0.5">(10)</th>
                                    <th className="border border-black p-0.5">(11)</th>
                                    <th className="border border-black p-0.5">(12)</th>
                                    <th className="border border-black p-0.5">(13)</th>
                                    <th className="border border-black p-0.5">(14)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {details.length > 0 ? (
                                    details.map((t, idx) => {
                                        const taskStartDate = t.subtaskInfo?.startDate || t.startDate;
                                        const isFromOct2026 = taskStartDate ? (new Date(taskStartDate) >= new Date('2026-10-01T00:00:00.000Z')) : true;
                                        const base = isFromOct2026 ? 10 : (t.baseScore !== undefined ? Number(t.baseScore) : (t.taskType === 'URGENT' ? 12 : 10));
                                        const diff = formatDiffRate(t.difficultyRate);
                                        const maxS = t.maxPossibleScore !== undefined 
                                            ? String(t.maxPossibleScore).replace('.', ',') 
                                            : (base * (t.difficultyRate || 1.0)).toFixed(1).replace('.', ',');
                                        const typeName = isFromOct2026 ? 'Thường xuyên' : (t.taskTypeName || (t.taskType === 'URGENT' ? 'Đột xuất' : 'Thường xuyên'));
                                        const deadlineRaw = t.subtaskInfo?.endDate || t.endDate;
                const deadline = deadlineRaw ? dayjs(deadlineRaw).format('D/M/YYYY') : '';
                                        const deptCode = user.department?.departmentCode || 'H29.60.01';
                                        const proof = (t.files && t.files.length > 0) ? t.files.map(f => f.fileName || f.name).join(', ') : '';
                                        const evaluationPeriodStr = periodType === 'QUARTER' 
                                            ? `Quý ${selectedQuarter}/${selectedYear}`
                                            : periodType === 'MONTH'
                                            ? `Tháng ${selectedMonth}/${selectedYear}`
                                            : `Năm ${selectedYear}`;

                                        return (
                                            <tr key={t._id || idx} className="hover:bg-gray-50">
                                                <td className="border border-black p-1 text-center font-medium">{idx + 1}</td>
                                                <td className="border border-black p-1 text-center font-medium">{deptCode}</td>
                                                <td className="border border-black p-1 text-left">
                                                    <div className="font-semibold text-gray-900">{t.title}</div>
                                                    {t.subtaskInfo?.title && (
                                                        <div className="text-[11px] text-blue-700 italic mt-0.5">
                                                            (Việc con: {t.subtaskInfo.title})
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="border border-black p-1 text-center">{t.outputResult || ''}</td>
                                                <td className="border border-black p-1 text-center">{deadline}</td>
                                                <td className="border border-black p-1 text-center">{typeName}</td>
                                                <td className="border border-black p-1 text-center">{base}</td>
                                                <td className="border border-black p-1 text-center">{diff}</td>
                                                <td className="border border-black p-1 text-center font-bold text-blue-900">{maxS}</td>
                                                <td className="border border-black p-1 text-left break-words whitespace-pre-line">{getIPCVProof(t)}</td>
                                                <td className="border border-black p-1 text-center">{getIPCVCompletedDate(t)}</td>
                                                <td className="border border-black p-1 text-center text-[11px]">{t.focusAxis || ''}</td>
                                                <td className="border border-black p-1 text-center font-medium text-green-700">Hoạt động</td>
                                                <td className="border border-black p-1 text-center font-medium">{evaluationPeriodStr}</td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={14} className="border border-black p-4 text-center italic text-gray-500">
                                            Không có công việc nào trong kỳ này.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Phần Chữ ký & Ngày tháng chuẩn 2 bên theo hình ảnh */}
                <div className="mt-6 pt-2 flex justify-between items-start text-xs sm:text-sm print:break-inside-avoid">
                    <div className="text-center w-5/12">
                        <div className="font-bold uppercase">XÁC NHẬN CỦA LÃNH ĐẠO ĐƠN VỊ</div>
                        <div className="italic text-xs mt-0.5">(Ký, ghi rõ họ tên)</div>
                        <div className="h-24"></div>
                    </div>
                    <div className="text-center w-5/12">
                        <div className="italic text-xs mb-1">
                            TP. Hồ Chí Minh, ngày ... tháng ... năm {selectedYear}
                        </div>
                        <div className="font-bold uppercase">
                            {reportType === 'IPCV'
                                ? 'NGƯỜI LẬP BIỂU'
                                : reportType === 'PL3' 
                                    ? 'CÁ NHÂN LẬP DANH MỤC SẢN PHẨM CÔNG VIỆC' 
                                    : 'CÁ NHÂN ĐÁNH GIÁ'}
                        </div>
                        <div className="italic text-xs mt-0.5">(Ký, ghi rõ họ tên)</div>
                        {effectiveSignature?.fileId ? (
                            <div className="h-20 flex items-center justify-center py-1">
                                <img 
                                    src={`${API_URL}/api/signature/image/${effectiveSignature.fileId}`} 
                                    alt="Chữ ký" 
                                    className="max-h-16 max-w-[160px] object-contain mix-blend-multiply pointer-events-none"
                                    crossOrigin="anonymous"
                                    onError={(e) => {
                                        e.target.style.display = 'none';
                                    }}
                                />
                            </div>
                        ) : (
                            <div className="h-20"></div>
                        )}
                        <div className="font-bold text-sm">{userName}</div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="bg-gray-100 min-h-screen p-4 sm:p-6 space-y-6">
            {/* Thanh điều khiển trên cùng (ẩn khi in) */}
            <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 print:hidden space-y-4">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <Title level={3} className="!mb-1 flex items-center gap-2 text-gray-800">
                            <PrinterOutlined className="text-blue-600 text-2xl" />
                            In Báo Cáo Công Việc & KPI
                        </Title>
                        <Text type="secondary" className="text-sm">
                            Xem trước bản in, xuất file Excel và PDF chuẩn theo mẫu Phụ lục 1B (Bản tự ĐG), Phụ lục 3, Phụ lục 4 & DMCV (iCPV).
                        </Text>
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto">
                        <Button 
                            icon={<ReloadOutlined />} 
                            onClick={fetchKpiData} 
                            loading={loading}
                            className="w-full sm:w-auto flex items-center justify-center font-medium"
                        >
                            Làm mới
                        </Button>
                        <Button 
                            type="primary" 
                            icon={<FileExcelOutlined />} 
                            onClick={handleExportExcel}
                            style={{ backgroundColor: '#52c41a', borderColor: '#52c41a' }}
                            disabled={!selectedUserId || recordsToRender.length === 0}
                            className="w-full sm:w-auto flex items-center justify-center font-medium"
                        >
                            Xuất Excel
                        </Button>
                        <Button 
                            type="primary" 
                            icon={<FilePdfOutlined />} 
                            onClick={handleExportPdf}
                            loading={isExportingPdf}
                            style={{ backgroundColor: '#ff4d4f', borderColor: '#ff4d4f' }}
                            disabled={!selectedUserId || recordsToRender.length === 0}
                            className="w-full sm:w-auto flex items-center justify-center font-medium"
                        >
                            Xuất PDF (300 DPI)
                        </Button>
                        <Button 
                            type="primary" 
                            icon={<PrinterOutlined />} 
                            onClick={handlePrintDirect}
                            disabled={!selectedUserId || recordsToRender.length === 0}
                            className="w-full sm:w-auto flex items-center justify-center font-medium"
                        >
                            In trực tiếp
                        </Button>
                    </div>
                </div>

                <Divider className="!my-2" />

                {/* Bộ chọn mẫu phụ lục và thời gian */}
                <Row gutter={[12, 12]} align="middle">
                    <Col xs={24} lg={12}>
                        <div className="text-xs text-gray-500 mb-1 font-semibold">Chọn Mẫu Phụ lục / Báo cáo:</div>
                        <div className="report-type-selector">
                            <Radio.Group 
                                value={reportType} 
                                onChange={(e) => setReportType(e.target.value)}
                                buttonStyle="solid"
                                className="w-full grid grid-cols-2 sm:grid-cols-4 rounded-lg overflow-hidden border border-blue-500/30"
                            >
                                <Radio.Button value="PL1B" className="text-center !border-none">
                                    <div className="flex flex-col items-center justify-center py-1 leading-tight">
                                        <span className="font-semibold text-xs sm:text-sm flex items-center gap-1">
                                            Phụ lục 1B
                                            {pl1bPendingList.length > 0 && (
                                                <span className="inline-flex items-center justify-center bg-orange-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1">
                                                    {pl1bPendingList.length}
                                                </span>
                                            )}
                                        </span>
                                        <span className="text-[10px] sm:text-[11px] opacity-80">(Bản tự ĐG)</span>
                                    </div>
                                </Radio.Button>
                                <Radio.Button value="PL3" className="text-center !border-none">
                                    <div className="flex flex-col items-center justify-center py-1 leading-tight">
                                        <span className="font-semibold text-xs sm:text-sm">Phụ lục 3</span>
                                        <span className="text-[10px] sm:text-[11px] opacity-80">(DMCV)</span>
                                    </div>
                                </Radio.Button>
                                <Radio.Button value="PL4" className="text-center !border-none">
                                    <div className="flex flex-col items-center justify-center py-1 leading-tight">
                                        <span className="font-semibold text-xs sm:text-sm">Phụ lục 4</span>
                                        <span className="text-[10px] sm:text-[11px] opacity-80">(Đánh giá KPI)</span>
                                    </div>
                                </Radio.Button>
                                <Radio.Button value="IPCV" className="text-center !border-none">
                                    <div className="flex flex-col items-center justify-center py-1 leading-tight">
                                        <span className="font-semibold text-xs sm:text-sm">DMCV</span>
                                        <span className="text-[10px] sm:text-[11px] opacity-80">(Mẫu iCPV)</span>
                                    </div>
                                </Radio.Button>
                            </Radio.Group>
                        </div>
                    </Col>

                    <Col xs={12} sm={8} lg={4}>
                        <div className="text-xs text-gray-500 mb-1 font-semibold">Kỳ đánh giá:</div>
                        <Select 
                            value={periodType} 
                            onChange={setPeriodType} 
                            style={{ width: '100%' }}
                        >
                            <Option value="QUARTER">Theo Quý</Option>
                            <Option value="MONTH">Theo Tháng</Option>
                            <Option value="YEAR">Cả năm</Option>
                        </Select>
                    </Col>

                    {periodType === 'QUARTER' && (
                        <Col xs={12} sm={8} lg={4}>
                            <div className="text-xs text-gray-500 mb-1 font-semibold">Chọn Quý:</div>
                            <Select 
                                value={selectedQuarter} 
                                onChange={setSelectedQuarter} 
                                style={{ width: '100%' }}
                            >
                                <Option value={1}>Quý 1 (T1 - T3)</Option>
                                <Option value={2}>Quý 2 (T4 - T6)</Option>
                                <Option value={3}>Quý 3 (T7 - T9)</Option>
                                <Option value={4}>Quý 4 (T10 - T12)</Option>
                            </Select>
                        </Col>
                    )}

                    {periodType === 'MONTH' && (
                        <Col xs={12} sm={8} lg={4}>
                            <div className="text-xs text-gray-500 mb-1 font-semibold">Chọn Tháng:</div>
                            <Select 
                                value={selectedMonth} 
                                onChange={setSelectedMonth} 
                                style={{ width: '100%' }}
                            >
                                {[...Array(12)].map((_, i) => (
                                    <Option key={i + 1} value={i + 1}>{`Tháng ${i + 1}`}</Option>
                                ))}
                            </Select>
                        </Col>
                    )}

                    <Col xs={periodType === 'YEAR' ? 12 : 24} sm={8} lg={periodType === 'YEAR' ? 8 : 4}>
                        <div className="text-xs text-gray-500 mb-1 font-semibold">Năm:</div>
                        <DatePicker 
                            picker="year" 
                            value={selectedYear ? dayjs(`${selectedYear}-01-01`) : null} 
                            onChange={(date) => {
                                if (date) setSelectedYear(date.year());
                            }} 
                            style={{ width: '100%' }}
                            format="YYYY"
                            allowClear={false}
                        />
                    </Col>

                    <Col xs={24} md={12}>
                        <div className="text-xs text-gray-500 mb-1 font-semibold">Phòng ban / Bộ phận:</div>
                        <Select 
                            value={selectedDept || (!isBGH ? myEffectiveDeptId : "")} 
                            onChange={(val) => {
                                setSelectedDept(val);
                                setSelectedUserId(null);
                            }} 
                            disabled={!isBGH}
                            allowClear={isBGH} 
                            placeholder={isBGH ? "Tất cả phòng ban / đơn vị" : (myEffectiveDeptName || "Đơn vị của tôi")}
                            style={{ width: '100%' }}
                            showSearch={isBGH}
                            optionFilterProp="children"
                        >
                            {isBGH && <Option value="">Tất cả phòng ban / đơn vị</Option>}
                            {departments
                                .filter(d => isBGH || String(d._id) === String(myEffectiveDeptId))
                                .map(d => (
                                    <Option key={d._id} value={d._id}>{d.departmentName}</Option>
                                ))
                            }
                            {!isBGH && myEffectiveDeptId && !departments.some(d => String(d._id) === String(myEffectiveDeptId)) && (
                                <Option key={myEffectiveDeptId} value={myEffectiveDeptId}>
                                    {myEffectiveDeptName || "Đơn vị của tôi"}
                                </Option>
                            )}
                        </Select>
                    </Col>

                    <Col xs={24} md={12}>
                        <div className="text-xs text-gray-500 mb-1 font-semibold">Cán bộ / Nhân viên:</div>
                        <Select 
                            value={selectedUserId} 
                            onChange={setSelectedUserId} 
                            placeholder="-- Chọn cán bộ / nhân viên --"
                            style={{ width: '100%' }}
                            showSearch
                            allowClear
                            optionFilterProp="label"
                            optionLabelProp="label"
                            filterOption={(input, option) => {
                                if (!input) return true;
                                const search = removeAccents(input.toLowerCase().trim());
                                const label = removeAccents(String(option?.label || option?.children || "").toLowerCase());
                                return label.includes(search);
                            }}
                        >
                            {/* Với BGH thì chỉ hiển thị theo danh sách cá nhân từng người, không hiển thị chọn gộp Tất cả */}
                            {!isBghDeptSelected && (isBGH || isCapTruong) && filteredUsers.length > 0 && (
                                <Option value="ALL" label={`Tất cả cán bộ trong đơn vị (${filteredUsers.length} người - In 1 lần)`}>
                                    <span className="font-bold text-blue-600">
                                        📋 Tất cả cán bộ trong đơn vị ({filteredUsers.length} người - In 1 lần)
                                    </span>
                                </Option>
                            )}
                            {userGroups.map((group) => (
                                group.users.length > 0 && (
                                    <Select.OptGroup key={group.key} label={group.label}>
                                        {group.users.map((u) => {
                                            const posStr = u.position?.positionName ? ` (${u.position.positionName})` : "";
                                            const deptStr = u.department?.departmentName ? ` - ${u.department.departmentName}` : "";
                                            const labelStr = `${u.name || ""}${posStr}${deptStr}`.trim();
                                            const pendingItems = pendingPl1bByUserId[String(u._id)] || [];
                                            return (
                                                <Option key={u._id} value={u._id} label={labelStr}>
                                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                                        <span>{labelStr}</span>
                                                        {pendingItems.length > 0 && (
                                                            <Tag color="orange" className="m-0 text-[11px] font-semibold">
                                                                Chờ duyệt 1B ({pendingItems.map(p => p.periodShort).join(', ')})
                                                            </Tag>
                                                        )}
                                                    </div>
                                                </Option>
                                            );
                                        })}
                                    </Select.OptGroup>
                                )
                            ))}
                        </Select>
                    </Col>
                </Row>
            </div>

            {/* Danh sách người đang gửi duyệt Phụ lục 1B (Click chọn nhanh để mở & duyệt ngay) */}
            {pl1bPendingList.length > 0 && (
                <div className="print:hidden bg-amber-50/90 border border-amber-200 rounded-xl p-3 sm:p-4 mb-5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div className="font-bold text-amber-900 text-xs sm:text-sm flex items-center gap-2">
                            <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
                            <span>
                                Danh sách cán bộ đang gửi duyệt Phụ lục 1B ({pl1bPendingList.length} hồ sơ) — Bấm vào tên để xem và duyệt:
                            </span>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {pl1bPendingList.map((item) => {
                            const u = item.user || {};
                            const isActive =
                                reportType === 'PL1B' &&
                                String(selectedUserId) === String(u._id) &&
                                periodType === item.periodType &&
                                Number(selectedYear) === Number(item.year) &&
                                (item.periodType !== 'QUARTER' || Number(selectedQuarter) === Number(item.quarter)) &&
                                (item.periodType !== 'MONTH' || Number(selectedMonth) === Number(item.month));
                            const periodBadge =
                                item.periodType === 'QUARTER'
                                    ? `Quý ${item.quarter}/${item.year}`
                                    : item.periodType === 'MONTH'
                                    ? `Tháng ${item.month}/${item.year}`
                                    : `Năm ${item.year}`;
                            return (
                                <button
                                    key={item._id}
                                    type="button"
                                    onClick={() => handleSelectPendingPl1bItem(item)}
                                    className={`text-left px-3 py-2 rounded-lg border transition-all text-xs flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 cursor-pointer ${
                                        isActive
                                            ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                                            : 'bg-white hover:bg-amber-100/70 text-slate-800 border-amber-300'
                                    }`}
                                >
                                    <span className="font-bold">{u.name || 'Cán bộ'}</span>
                                    <span className={isActive ? 'text-blue-100' : 'text-slate-500'}>
                                        ({u.position?.positionName || 'Cán bộ'}{u.department?.departmentName ? ` - ${u.department.departmentName}` : ''})
                                    </span>
                                    <span className={`px-1.5 py-0.5 rounded font-semibold text-[11px] ${
                                        isActive ? 'bg-blue-500 text-white' : 'bg-amber-100 text-amber-800'
                                    }`}>
                                        {periodBadge} • {item.finalTotalScore ?? 0}đ
                                    </span>
                                    {item.submittedAt && (
                                        <span className={`text-[11px] ${isActive ? 'text-blue-100' : 'text-slate-400'}`}>
                                            {dayjs(item.submittedAt).format('DD/MM HH:mm')}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Vùng hiển thị Trang In Văn bản (Paper Preview Container) */}
            <div className="flex justify-center">
                {loading ? (
                    <div className="py-24 text-center bg-white rounded-xl w-full max-w-5xl shadow-sm border border-gray-200">
                        <Spin size="large" tip="Đang tải dữ liệu báo cáo..." />
                    </div>
                ) : !selectedUserId ? (
                    <div className="py-24 text-center bg-white rounded-xl w-full max-w-5xl shadow-sm border border-gray-200">
                        <Empty 
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description={
                                <div className="space-y-1">
                                    <div className="font-semibold text-base text-gray-700">
                                        Chưa chọn Cán bộ / Nhân viên
                                    </div>
                                    <div className="text-gray-500 text-sm">
                                        Vui lòng chọn Cán bộ / Nhân viên ở bộ lọc bên trên để xem trước và in báo cáo.
                                    </div>
                                </div>
                            } 
                        />
                    </div>
                ) : recordsToRender.length === 0 ? (
                    <div className="py-24 text-center bg-white rounded-xl w-full max-w-5xl shadow-sm border border-gray-200">
                        <Empty description="Không có dữ liệu công việc trong kỳ này để tạo báo cáo." />
                    </div>
                ) : (
                    <div className="flex flex-col items-center w-full">
                        {/* Thanh công cụ Tiện ích Phụ lục 1B (Nằm ngoài giấy in để không bị dính vào văn bản khi in/xuất PDF) */}
                        {reportType === 'PL1B' && currentUserRecord && (
                            <div className="print:hidden w-full max-w-5xl mb-4">
                                {(() => {
                                    const user = currentUserRecord.user || {};
                                    const pState = getEffectivePl1bState(user, 0);
                                    const { totalScoreA, kpiScore70, bonusScore, finalTotalScore } = computePl1bScoreSummary(currentUserRecord, pState);
                                    const isLockedForUser = pState?.status === 'APPROVED' && !isManagerOrAdmin;

                                    return (
                                        <PhuLuc1BToolbar
                                            pl1bState={pState}
                                            userRecord={currentUserRecord}
                                            onChangeState={(st) => handleUpdatePl1bStateForUser(user._id || 0, st)}
                                            onSelectAllMax={() => handleSelectAllMaxForUser(user._id || 0, pState)}
                                            onResetScores={() => handleResetScoresForUser(user._id || 0, pState)}
                                            onSaveDraft={() => handleSaveOrSubmitPl1b(currentUserRecord, 'SAVE_DRAFT')}
                                            onSubmitForApproval={() => handleSaveOrSubmitPl1b(currentUserRecord, 'SUBMIT')}
                                            onApprove={() => handleApprovePl1b(currentUserRecord)}
                                            onUndoApprove={() => handleUndoApprovePl1b(currentUserRecord)}
                                            onOpenHistory={() => setHistoryModalState({
                                                open: true,
                                                history: pState?.history || [],
                                                userName: user?.name || '',
                                            })}
                                            canApprove={canEditQualityRate}
                                            isManagerOrAdmin={isManagerOrAdmin}
                                            isLockedForUser={isLockedForUser}
                                            requiresBghReviewer={requiresBghReviewer}
                                            bghUsers={bghUsers}
                                            submitting={pl1bSubmitting}
                                            approving={pl1bApproving}
                                            undoing={pl1bUndoing}
                                            totalScoreA={totalScoreA}
                                            kpiScore70={kpiScore70}
                                            bonusScore={bonusScore}
                                            finalTotalScore={finalTotalScore}
                                        />
                                    );
                                })()}
                            </div>
                        )}

                        <div 
                            ref={reportPrintRef} 
                            id="report-paper-container"
                            className={`bg-white shadow-md border border-gray-300 p-6 sm:p-10 text-black transition-all ${
                                reportType === 'IPCV' ? 'w-full max-w-[1440px]' : reportType === 'PL4' ? 'w-full max-w-6xl' : 'w-full max-w-5xl'
                            }`}
                            style={{
                                fontFamily: '"Times New Roman", Times, serif',
                                minHeight: '297mm',
                                fontSize: '13px',
                                lineHeight: '1.35'
                            }}
                        >
                            {recordsToRender.map((record, recIdx) => 
                                renderReportSheet(record, recIdx, recIdx === recordsToRender.length - 1)
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Modal Lịch sử thao tác Phụ lục 1B */}
            <PhuLuc1BHistoryModal
                open={historyModalState.open}
                onClose={() => setHistoryModalState(prev => ({ ...prev, open: false }))}
                history={historyModalState.history}
                targetUserName={historyModalState.userName}
            />

            {/* CSS Print & UI Styles */}
            <style dangerouslySetInnerHTML={{ __html: `
                .report-type-selector .ant-radio-button-wrapper {
                    height: auto !important;
                    min-height: 42px !important;
                    line-height: 1.25 !important;
                    padding: 4px 6px !important;
                    display: inline-flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    text-align: center !important;
                    white-space: normal !important;
                    border: none !important;
                }
                .report-type-selector .ant-radio-button-wrapper:not(:first-child)::before {
                    display: none !important;
                }
                .report-type-selector .ant-radio-button-wrapper-checked {
                    background-color: #1677ff !important;
                    color: white !important;
                }
                .report-type-selector .ant-radio-button-wrapper:hover:not(.ant-radio-button-wrapper-checked) {
                    background-color: #f0f7ff !important;
                }
                @media print {
                    body {
                        background: white !important;
                        color: black !important;
                        padding: 0 !important;
                        margin: 0 !important;
                    }
                    /* Ẩn tất cả ngoại trừ paper container */
                    .print\\:hidden, 
                    header, 
                    nav, 
                    aside, 
                    .ant-layout-sider, 
                    .ant-layout-header,
                    .ant-float-btn,
                    #chatbot-widget-container {
                        display: none !important;
                    }
                    #report-paper-container {
                        border: none !important;
                        box-shadow: none !important;
                        padding: 0 !important;
                        margin: 0 auto !important;
                        width: 100% !important;
                        max-width: 100% !important;
                    }
                    table {
                        border-collapse: collapse !important;
                    }
                    table:not(.pl1b-info-table),
                    table:not(.pl1b-info-table) th,
                    table:not(.pl1b-info-table) td {
                        border: 1px solid black !important;
                    }
                    table.pl1b-info-table,
                    table.pl1b-info-table th,
                    table.pl1b-info-table td {
                        border: none !important;
                    }
                    @page {
                        size: ${(reportType === 'PL4' || reportType === 'IPCV') ? 'A4 landscape' : 'A4 portrait'};
                        margin: 15mm 10mm 15mm 10mm;
                    }
                }
            ` }} />
        </div>
    );
};

export default TaskReportPage;
