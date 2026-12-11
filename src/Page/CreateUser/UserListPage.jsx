import { useState, useEffect, useMemo } from "react";
import { Select, Form, Button, Table, message, notification, Spin, Modal, Input, Card, Upload, Alert, Tag, Tooltip, Switch, Tabs, DatePicker } from "antd";
import { getAllUsersCanSearchBanUser, updateUserInfo, disableUser, restoreUser, deleteUser, importUsersApi, syncUserRolesApi } from "../../api/auth";
import { getAllPositions } from "../../api/PositionAPI";
import { getAllDepartments } from "../../api/DepartmentAPI";
import { Link } from "react-router-dom";
import Cookies from "js-cookie";
import { jwtDecode } from "jwt-decode";
import {
  EditOutlined,
  UserDeleteOutlined,
  UserAddOutlined,
  DeleteOutlined,
  SearchOutlined,
  ReloadOutlined,
  FileExcelOutlined,
  UploadOutlined,
  DownloadOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  SwapOutlined,
} from "@ant-design/icons";
import FilterFormWrapper from "../../components/FilterFormWrapper.jsx";
import { removeVietnameseTones } from "../../utils/stringUtils";
import { previewHandover, executeHandover } from "../../api/handoverApi";
import * as XLSX from "xlsx";
import dayjs from "dayjs";

// const { Title } = Typography;

const UserListPage = () => {
  const [users, setUsers] = useState([]);
  const [allUsers, setAllUsers] = useState([]); // Lưu toàn bộ danh sách người dùng
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [isModalVisible, setIsModalVisible] = useState(false);  
  const [isRestoreModalVisible, setIsRestoreModalVisible] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  // eslint-disable-next-line no-unused-vars
  const [selectedRole, setSelectedRole] = useState(null);
  const [form] = Form.useForm();
  const [restoreForm] = Form.useForm();
  const [currentUserRole, setCurrentUserRole] = useState("");
  const [positions, setPositions] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 20,
    pageSizeOptions: ['10', '20', '50', '100'],
  });
  
  // State cho bộ lọc
  const [filters, setFilters] = useState({
    name: "",
    email: "",
    mobile: "",
    position: null,
    department: null,
  });

  // State cho Import / Export Excel
  const [isImportModalVisible, setIsImportModalVisible] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [parsedUsers, setParsedUsers] = useState([]);
  const [importSummary, setImportSummary] = useState({ total: 0, valid: 0, invalid: 0 });

  // State cho Bàn giao công việc tự động (Handover Assistant)
  const [isHandoverModalVisible, setIsHandoverModalVisible] = useState(false);
  const [handoverLoading, setHandoverLoading] = useState(false);
  const [handoverTargetUser, setHandoverTargetUser] = useState(null);
  const [handoverPreviewData, setHandoverPreviewData] = useState(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [handoverActiveTab, setHandoverActiveTab] = useState("tasks");
  const [handoverSearch, setHandoverSearch] = useState("");
  const [handoverDeadlineFilter, setHandoverDeadlineFilter] = useState("ALL");
  const [handoverDeadlineRange, setHandoverDeadlineRange] = useState(null);
  const [handoverPageSize, setHandoverPageSize] = useState(10);
  const [handoverForm] = Form.useForm();

  // Danh sách vai trò hiển thị và tra cứu
  const displayRoles = [
    { _id: "admin", name: "Quản trị viên (Admin)" },
    { _id: "manager", name: "Manager" },
    { _id: "bgh", name: "Ban Giám hiệu" },
    { _id: "staff", name: "Cấp trưởng" },
    { _id: "cappho", name: "Cấp phó" },
    { _id: "chuyenvien", name: "GV-VC" },
  ];
  const roles = displayRoles;

  // Danh sách vai trò có thể phân quyền / chỉnh sửa (Chỉ Admin mới có quyền chọn vai trò Admin; Manager không thấy và không được tạo/gán Admin)
  const assignableRoles = useMemo(() => {
    const list = [
      { _id: "manager", name: "Manager" },
      { _id: "bgh", name: "Ban Giám hiệu" },
      { _id: "staff", name: "Cấp trưởng" },
      { _id: "cappho", name: "Cấp phó" },
      { _id: "chuyenvien", name: "GV-VC" },
    ];
    if (currentUserRole === "admin") {
      return [{ _id: "admin", name: "Quản trị viên (Admin)" }, ...list];
    }
    return list;
  }, [currentUserRole]);

  // Lấy role của user từ token
  useEffect(() => {
    const token = Cookies.get("accessToken");
    if (token) {
      try {
        const decodedToken = jwtDecode(token);
        setCurrentUserRole(decodedToken.role || "");
      } catch (error) {
        console.error("Lỗi khi decode token:", error);
        setCurrentUserRole("");
      }
    }
  }, []);

  // Lấy danh sách người dùng, positions và departments từ API
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [usersResponse, positionsData, departmentsData] = await Promise.all([
          getAllUsersCanSearchBanUser(),
          getAllPositions(),
          getAllDepartments(),
        ]);

        const usersList = usersResponse.users || [];
        setUsers(usersList);
        setAllUsers(usersList);

        if (positionsData && Array.isArray(positionsData.AllPosition)) {
          const positionNames = positionsData.AllPosition.map((position) => ({
            _id: position._id,
            name: position.positionName,
            code: position.positionCode,
          }));
          setPositions(positionNames);
        } else {
          message.error("Dữ liệu Chức vụ không hợp lệ");
        }

        if (departmentsData && Array.isArray(departmentsData.AllDepartment)) {
          const departmentNames = departmentsData.AllDepartment.map((department) => ({
            _id: department._id,
            name: department.departmentName,
          }));
          setDepartments(departmentNames);
        } else {
          message.error("Dữ liệu phòng ban không hợp lệ");
        }
      } catch (error) {
        message.error("Lỗi khi tải dữ liệu!");
        console.error("Lỗi lấy dữ liệu:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Xử lý xóa người dùng
  const handleDelete = async (userId) => {
    Modal.confirm({
      title: "Bạn có chắc chắn muốn xóa người dùng này?",
      content: "Hành động này không thể hoàn tác!",
      okText: "Xóa",
      cancelText: "Hủy",
      okType: "danger",
      onOk: async () => {
        try {
          const response = await deleteUser(userId);
          if (response.success) {
            const updatedUsers = allUsers.filter((user) => user._id !== userId);
            setAllUsers(updatedUsers);
            message.success("Xóa người dùng thành công!");
          } else {
            message.error(response.message || "Lỗi khi xóa người dùng!");
          }
        } catch (error) {
          message.error(error.message || "Lỗi khi xóa người dùng!");
          console.error("Lỗi khi xóa:", error);
        }
      },
    });
  };

  // Vô hiệu hóa người dùng
  const handleBan = async (userId) => {
    Modal.confirm({
      title: "Bạn có chắc chắn muốn vô hiệu hóa người dùng này?",
      okText: "Vô hiệu hóa",
      cancelText: "Hủy",
      okType: "danger",
      onOk: async () => {
        try {
          const response = await disableUser(userId);
          if (response.success) {
            const updatedUsers = allUsers.map((user) => (user._id === userId ? { ...user, role: null } : user));
            setAllUsers(updatedUsers);
            message.success("Vô hiệu hóa người dùng thành công!");
          } else {
            message.error(response.message || "Lỗi khi vô hiệu hóa người dùng!");
          }
        } catch (error) {
          message.error(error.message);
          console.error("Lỗi khi vô hiệu hóa:", error);
        }
      },
    });
  };

  // Mở modal khôi phục
  const handleUnban = (user) => {
    setSelectedUser(user);
    setIsRestoreModalVisible(true);
  };

  // Khôi phục người dùng
  const handleRestore = async (values) => {
    if (!selectedUser) return;
    if (values.role === "admin" && currentUserRole !== "admin") {
      message.error("Chỉ Quản trị viên (Admin) mới có quyền kích hoạt với vai trò Admin!");
      return;
    }
    try {
      const response = await restoreUser(selectedUser._id, values.role);
      if (response.success) {
        const updatedUsers = allUsers.map((user) =>
          user._id === selectedUser._id ? { ...user, role: values.role } : user
        );
        setAllUsers(updatedUsers);
        message.success("Kích hoạt người dùng thành công!");
        setIsRestoreModalVisible(false);
        restoreForm.resetFields();
      } else {
        message.error(response.message || "Lỗi khi kích hoạt người dùng!");
      }
    } catch (error) {
      message.error(error.message);
      console.error("Lỗi khi khôi phục:", error);
    }
  };

  // Xử lý bật/tắt (hoạt động / ngưng hoạt động) tài khoản người dùng
  const handleToggleUserStatus = (user, checked) => {
    if (!checked) {
      // Muốn ngưng hoạt động (vô hiệu hóa) tài khoản
      handleBan(user._id);
    } else {
      // Muốn kích hoạt lại tài khoản
      handleUnban(user);
    }
  };

  // Mở modal chỉnh sửa
  const handleEdit = (user) => {
    setSelectedUser(user);
    form.setFieldsValue({
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      birthDate: user.birthDate || "",
      partyPosition: user.partyPosition || "",
      unionPosition: user.unionPosition || "",
      zaloId: user.zaloId || "",
      role: user.role,
      position: typeof user.position === "object" ? user.position?._id : user.position,
      department: typeof user.department === "object" ? user.department?._id : user.department,
      description: user.description || "",
      password: "",
    });
    setIsModalVisible(true);
  };

  // Cập nhật thông tin người dùng
  const handleUpdate = async (values) => {
    if (!selectedUser || updating) return;
    if (values.role === "admin" && currentUserRole !== "admin") {
      message.error("Chỉ Quản trị viên (Admin) mới có quyền phân quyền vai trò Admin!");
      return;
    }
    if (selectedUser.role === "admin" && currentUserRole !== "admin") {
      message.error("Bạn không có quyền chỉnh sửa tài khoản Quản trị viên (Admin)!");
      return;
    }
    setUpdating(true);
    try {
      const updatedData = {
        name: values.name,
        email: values.email,
        mobile: values.mobile,
        birthDate: values.birthDate || "",
        partyPosition: values.partyPosition || "",
        unionPosition: values.unionPosition || "",
        zaloId: values.zaloId,
        role: values.role,
        position: values.position,
        department: values.department,
        description: values.description || "",
        password: values.password || undefined,
      };
      const response = await updateUserInfo(selectedUser._id, updatedData);
      if (response && (response.success || response.data)) {
        const updatedUserFromServer = response.data;
        const positionObj = positions.find((p) => p._id === values.position);
        const departmentObj = departments.find((d) => d._id === values.department);

        setAllUsers((prev) =>
          prev.map((user) =>
            user._id === selectedUser._id
              ? {
                  ...user,
                  ...updatedData,
                  ...(updatedUserFromServer || {}),
                  position:
                    updatedUserFromServer?.position && typeof updatedUserFromServer.position === "object"
                      ? updatedUserFromServer.position
                      : positionObj
                      ? { _id: positionObj._id, positionName: positionObj.name, positionCode: positionObj.code }
                      : user.position,
                  department:
                    updatedUserFromServer?.department && typeof updatedUserFromServer.department === "object"
                      ? updatedUserFromServer.department
                      : departmentObj
                      ? { _id: departmentObj._id, departmentName: departmentObj.name }
                      : user.department,
                }
              : user
          )
        );
        setIsModalVisible(false);
        setSelectedUser(null);
        form.resetFields();
        notification.success({
          message: "Cập nhật thành công",
          description: `Đã cập nhật thông tin người dùng "${values.name}".`,
          placement: "topRight",
          duration: 3,
        });
        message.success("Cập nhật thông tin người dùng thành công!");

        // Đồng bộ lại danh sách mới nhất từ server ở chế độ nền
        getAllUsersCanSearchBanUser()
          .then((usersResponse) => {
            if (usersResponse && Array.isArray(usersResponse.users)) {
              setAllUsers(usersResponse.users);
            }
          })
          .catch(() => {});
      } else {
        message.error(response?.message || "Lỗi khi cập nhật thông tin người dùng!");
      }
    } catch (error) {
      const errMsg = typeof error === "string" ? error : (error?.message || "Lỗi khi cập nhật thông tin người dùng!");
      notification.error({
        message: "Cập nhật thất bại",
        description: errMsg,
        placement: "topRight",
      });
      message.error(errMsg);
      console.error("Lỗi khi cập nhật:", error);
    } finally {
      setUpdating(false);
    }
  };


  // Đồng bộ toàn bộ vai trò người dùng trong hệ thống theo chức vụ
  const [syncingRoles, setSyncingRoles] = useState(false);
  const handleAutoSyncRoles = async () => {
    Modal.confirm({
      title: "Tự động đồng bộ vai trò theo chức vụ",
      content: "Hệ thống sẽ rà soát tất cả tài khoản trong đơn vị: Cấp trưởng đơn vị sẽ nhận vai trò Cấp trưởng, Cấp phó nhận vai trò Cấp phó, Giảng viên/chuyên viên nhận vai trò GV-VC. Bạn có muốn thực hiện không?",
      okText: "Đồng bộ ngay",
      cancelText: "Hủy",
      onOk: async () => {
        try {
          setSyncingRoles(true);
          const res = await syncUserRolesApi();
          if (res.success) {
            message.success(res.message || "Đã đồng bộ vai trò thành công!");
            // Tải lại danh sách người dùng để hiển thị chính xác
            const usersResponse = await getAllUsersCanSearchBanUser();
            const usersList = usersResponse.users || [];
            setUsers(usersList);
            setAllUsers(usersList);
          } else {
            message.error(res.message || "Lỗi khi đồng bộ vai trò!");
          }
        } catch (err) {
          message.error(err.message || "Lỗi khi đồng bộ vai trò");
        } finally {
          setSyncingRoles(false);
        }
      },
    });
  };

  // Kiểm tra quyền chỉnh sửa/vô hiệu hóa/khôi phục/xóa
  const hasPermission = () => {
    return currentUserRole === "admin" || currentUserRole === "manager";
  };

  // ======================= XUẤT / NHẬP EXCEL =======================
  const normalize = (str) =>
    str ? removeVietnameseTones(String(str).trim().toLowerCase()) : "";

  // 1. Xuất danh sách người dùng ra Excel
  const handleExportExcel = () => {
    if (!users || users.length === 0) {
      message.warning("Không có dữ liệu người dùng để xuất Excel");
      return;
    }

    const exportRows = users.map((u, idx) => {
      const posName =
        u.position?.positionName ||
        positions.find((p) => p._id === u.position)?.name ||
        "";
      const deptName =
        u.department?.departmentName ||
        departments.find((d) => d._id === u.department)?.name ||
        "";
      const roleObj = roles.find((r) => r._id === u.role);
      const roleName =
        u.role === "admin"
          ? "Quản trị viên (Admin)"
          : roleObj
          ? roleObj.name
          : u.role || "Vô hiệu hóa";
      const statusStr = u.role ? "Đang hoạt động" : "Đã vô hiệu hóa";

      return {
        STT: idx + 1,
        "Họ và tên": u.name || "",
        Email: u.email || "",
        "Số điện thoại": u.mobile || "",
        "Ngày sinh": u.birthDate || "",
        "Chức vụ Đảng": u.partyPosition || "",
        "Chức vụ đoàn thể": u.unionPosition || "",
        "Đơn vị / Phòng ban": deptName,
        "Chức vụ": posName,
        "Vai trò": roleName,
        "Trạng thái": statusStr,
        "Ghi chú / Mô tả": u.description || "",
      };
    });

    const ws = XLSX.utils.json_to_sheet(exportRows);
    ws["!cols"] = [
      { wch: 6 },  // STT
      { wch: 25 }, // Họ tên
      { wch: 28 }, // Email
      { wch: 15 }, // SĐT
      { wch: 14 }, // Ngày sinh
      { wch: 20 }, // Chức vụ Đảng
      { wch: 22 }, // Chức vụ đoàn thể
      { wch: 28 }, // Đơn vị
      { wch: 20 }, // Chức vụ
      { wch: 18 }, // Vai trò
      { wch: 16 }, // Trạng thái
      { wch: 30 }, // Ghi chú
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Danh_Sach_Nguoi_Dung");
    XLSX.writeFile(wb, `Danh_Sach_Nguoi_Dung_${dayjs().format("YYYYMMDD_HHmm")}.xlsx`);
    message.success(`Đã xuất thành công ${exportRows.length} người dùng ra file Excel!`);
  };

  // 2. Tải file mẫu Excel kèm Sheet danh mục tham chiếu (Đơn vị, Chức vụ, Vai trò)
  const handleDownloadTemplate = () => {
    const sampleDept = departments[0]?.name || "Khoa Công Nghệ Thông Tin";
    const sampleDept2 = departments[1]?.name || departments[0]?.name || "Phòng Đào Tạo";
    const samplePos = positions[0]?.name || "Giảng viên";
    const samplePos2 = positions[1]?.name || positions[0]?.name || "Chuyên viên";

    const templateData = [
      {
        STT: 1,
        "Họ và tên (*)": "Nguyễn Văn A",
        "Email (*)": "nguyenvana@namsaigon.edu.vn",
        "Số điện thoại (*)": "0901234567",
        "Ngày sinh": "15/08/1985",
        "Chức vụ Đảng": "Đảng viên",
        "Chức vụ đoàn thể": "Công đoàn viên",
        "Mật khẩu": "123456",
        "Đơn vị / Phòng ban (*)": sampleDept,
        "Chức vụ (*)": samplePos,
        "Vai trò (*)": "Cấp trưởng",
        "Ghi chú": "Cán bộ quản lý",
      },
      {
        STT: 2,
        "Họ và tên (*)": "Trần Thị B",
        "Email (*)": "tranthib@namsaigon.edu.vn",
        "Số điện thoại (*)": "0912345678",
        "Ngày sinh": "20/10/1992",
        "Chức vụ Đảng": "",
        "Chức vụ đoàn thể": "Công đoàn viên",
        "Mật khẩu": "123456",
        "Đơn vị / Phòng ban (*)": sampleDept2,
        "Chức vụ (*)": samplePos2,
        "Vai trò (*)": "GV-VC",
        "Ghi chú": "Nhân viên phòng ban / Giảng viên",
      },
    ];

    const wsUsers = XLSX.utils.json_to_sheet(templateData);
    wsUsers["!cols"] = [
      { wch: 6 },  // STT
      { wch: 22 }, // Họ tên
      { wch: 30 }, // Email
      { wch: 16 }, // SĐT
      { wch: 14 }, // Ngày sinh
      { wch: 20 }, // Chức vụ Đảng
      { wch: 22 }, // Chức vụ đoàn thể
      { wch: 14 }, // Mật khẩu
      { wch: 32 }, // Đơn vị
      { wch: 22 }, // Chức vụ
      { wch: 18 }, // Vai trò
      { wch: 26 }, // Ghi chú
    ];

    // Sheet 2: Danh mục tham chiếu
    const maxRows = Math.max(departments.length, positions.length, roles.length, 5);
    const refData = [];
    for (let i = 0; i < maxRows; i++) {
      const dept = departments[i];
      const pos = positions[i];
      const role = roles[i];

      let note = "";
      if (i === 0) note = "1. Các cột có dấu (*) là thông tin bắt buộc phải có.";
      else if (i === 1) note = "2. Cột Đơn vị / Phòng ban: nhập đúng tên theo danh mục tại sheet này.";
      else if (i === 2) note = "3. Cột Chức vụ: nhập đúng tên theo danh mục tại sheet này.";
      else if (i === 3) note = "4. Cột Vai trò có thể nhập: Manager, Ban Giám hiệu (bgh), Cấp trưởng, Cấp phó, GV-VC (hoặc Chuyên viên).";
      else if (i === 4) note = "5. Cột Mật khẩu nếu để trống thì hệ thống sẽ tự đặt mặc định là 123456.";

      refData.push({
        "STT ĐV": dept ? i + 1 : "",
        "Đơn vị / Phòng ban": dept ? dept.name : "",
        "STT CV": pos ? i + 1 : "",
        "Chức vụ": pos ? pos.name : "",
        "Mã vai trò": role ? role._id : "",
        "Tên vai trò": role ? role.name : "",
        "Hướng dẫn nhập liệu": note,
      });
    }

    const wsRef = XLSX.utils.json_to_sheet(refData);
    wsRef["!cols"] = [
      { wch: 8 },  // STT ĐV
      { wch: 32 }, // Đơn vị
      { wch: 8 },  // STT CV
      { wch: 24 }, // Chức vụ
      { wch: 14 }, // Mã vai trò
      { wch: 18 }, // Tên vai trò
      { wch: 65 }, // Hướng dẫn
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, wsUsers, "Danh_Sach_Nguoi_Dung");
    XLSX.utils.book_append_sheet(wb, wsRef, "Danh_Muc_Tham_Chieu");

    XLSX.writeFile(wb, "Mau_Import_Nguoi_Dung_NSG.xlsx");
    message.success("Đã tải file mẫu Excel kèm Sheet danh mục tham chiếu!");
  };

  // Tra cứu Đơn vị / Chức vụ / Vai trò
  const resolveRole = (input) => {
    if (!input) return null;
    const s = normalize(input);
    if (s.includes("quan tri") || s === "admin") {
      return currentUserRole === "admin" ? "admin" : null;
    }
    if (s.includes("manager") || s.includes("quan ly")) return "manager";
    if (s.includes("ban giam hieu") || s === "bgh" || s.includes("hieu truong")) return "bgh";
    if (s.includes("truong") || s === "staff" || s.includes("cap truong")) return "staff";
    if (s.includes("pho") || s === "cappho" || s.includes("cap pho")) return "cappho";
    if (
      s.includes("chuyen vien") ||
      s === "chuyenvien" ||
      s.includes("nhan vien") ||
      s.includes("gv-vc") ||
      s.includes("gvvc") ||
      s.includes("giang vien") ||
      s.includes("vien chuc")
    )
      return "chuyenvien";
    return null;
  };

  const resolveDepartment = (input) => {
    if (!input) return null;
    const norm = normalize(input);
    let found = departments.find((d) => normalize(d.name) === norm);
    if (!found) {
      found = departments.find(
        (d) => normalize(d.name).includes(norm) || norm.includes(normalize(d.name))
      );
    }
    return found || null;
  };

  const resolvePosition = (input) => {
    if (!input) return null;
    const norm = normalize(input);
    let found = positions.find((p) => normalize(p.name) === norm);
    if (!found) {
      found = positions.find(
        (p) => normalize(p.name).includes(norm) || norm.includes(normalize(p.name))
      );
    }
    return found || null;
  };

  // 3. Đọc và phân tích file Excel import
  const handleFileUpload = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rawJson = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

        if (!rawJson || rawJson.length === 0) {
          message.error("File Excel không có dữ liệu!");
          return;
        }

        const parsed = [];
        let validCount = 0;
        let invalidCount = 0;
        const emailSet = new Set(allUsers.map((u) => (u.email || "").toLowerCase()));
        const fileEmailSet = new Set();

        rawJson.forEach((row, idx) => {
          const getVal = (...keys) => {
            for (const k of Object.keys(row)) {
              const kNorm = normalize(k);
              for (const target of keys) {
                if (kNorm.includes(normalize(target))) {
                  return String(row[k]).trim();
                }
              }
            }
            return "";
          };

          const name = getVal("ho va ten", "ho ten", "ten", "name");
          const email = getVal("email", "thu dien tu").toLowerCase();
          const mobile = getVal("so dien thoai", "sdt", "dien thoai", "mobile", "phone");
          const birthDate = getVal("ngay sinh", "dob", "birth");
          const partyPosition = getVal("chuc vu dang", "party");
          const unionPosition = getVal("chuc vu doan the", "doan the", "union");
          const password = getVal("mat khau", "password") || "123456";
          const deptRaw = getVal("don vi", "phong ban", "khoa", "department");
          const posRaw = getVal("chuc vu", "position");
          const roleRaw = getVal("vai tro", "role", "quyen");
          const description = getVal("ghi chu", "mo ta", "description");

          const errors = [];
          if (!name) errors.push("Thiếu Họ và tên");
          if (!email) {
            errors.push("Thiếu Email");
          } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            errors.push("Email không hợp lệ");
          } else if (emailSet.has(email)) {
            errors.push("Email đã tồn tại trên hệ thống");
          } else if (fileEmailSet.has(email)) {
            errors.push("Email bị trùng lặp trong file");
          }

          if (!mobile) errors.push("Thiếu Số điện thoại");

          const matchedDept = resolveDepartment(deptRaw);
          if (!matchedDept) {
            errors.push(`Không tìm thấy đơn vị '${deptRaw || "Trống"}'`);
          }

          const matchedPos = resolvePosition(posRaw);
          if (!matchedPos) {
            errors.push(`Không tìm thấy chức vụ '${posRaw || "Trống"}'`);
          }

          const matchedRole = resolveRole(roleRaw);
          if (!matchedRole) {
            errors.push(
              `Vai trò '${roleRaw || "Trống"}' không hợp lệ (hỗ trợ: Manager, Cấp trưởng, Cấp phó, GV-VC)`
            );
          }

          if (email && !fileEmailSet.has(email)) {
            fileEmailSet.add(email);
          }

          const isValid = errors.length === 0;
          if (isValid) validCount++;
          else invalidCount++;

          parsed.push({
            key: idx,
            rowNumber: idx + 2,
            name,
            email,
            mobile,
            birthDate,
            partyPosition,
            unionPosition,
            password,
            department: matchedDept ? matchedDept._id : null,
            departmentName: matchedDept ? matchedDept.name : deptRaw,
            position: matchedPos ? matchedPos._id : null,
            positionName: matchedPos ? matchedPos.name : posRaw,
            role: matchedRole || "staff",
            roleName: roles.find((r) => r._id === matchedRole)?.name || roleRaw,
            description,
            isValid,
            errors,
          });
        });

        setParsedUsers(parsed);
        setImportSummary({ total: parsed.length, valid: validCount, invalid: invalidCount });
        setIsImportModalVisible(true);
      } catch (err) {
        console.error("Lỗi đọc file Excel:", err);
        message.error("Không thể đọc nội dung file Excel!");
      }
    };
    reader.readAsArrayBuffer(file);
    return false;
  };

  // 4. Xác nhận Import dữ liệu hợp lệ
  const handleExecuteImport = async () => {
    const validUsers = parsedUsers.filter((u) => u.isValid);
    if (validUsers.length === 0) {
      message.warning("Không có dòng dữ liệu hợp lệ nào để import!");
      return;
    }

    try {
      setImportLoading(true);
      const payload = validUsers.map((u) => ({
        name: u.name,
        email: u.email,
        mobile: u.mobile,
        birthDate: u.birthDate || "",
        partyPosition: u.partyPosition || "",
        unionPosition: u.unionPosition || "",
        password: u.password,
        department: u.department,
        position: u.position,
        role: u.role,
        description: u.description,
      }));

      const res = await importUsersApi(payload);
      if (res.success) {
        message.success(res.message || `Đã nhập thành công ${res.createdCount} người dùng!`);
        setIsImportModalVisible(false);
        setParsedUsers([]);
        // Nạp lại danh sách người dùng
        const usersResponse = await getAllUsersCanSearchBanUser();
        if (usersResponse && usersResponse.users) {
          setUsers(usersResponse.users);
          setAllUsers(usersResponse.users);
        }
      } else {
        message.error(res.message || "Lỗi khi nhập danh sách người dùng!");
      }
    } catch (err) {
      console.error(err);
      message.error(err.toString() || "Lỗi khi nhập danh sách người dùng!");
    } finally {
      setImportLoading(false);
    }
  };

  // Mở modal bàn giao và quét số lượng việc tồn đọng
  const handleOpenHandover = async (user) => {
    setHandoverTargetUser(user);
    setIsHandoverModalVisible(true);
    setHandoverLoading(true);
    setSelectedTaskIds([]);
    setSelectedDocIds([]);
    setHandoverSearch("");
    setHandoverDeadlineFilter("ALL");
    setHandoverDeadlineRange(null);
    setHandoverPageSize(10);
    handoverForm.resetFields();
    try {
      const res = await previewHandover(user._id);
      if (res.success) {
        const preview = res.data || {};
        setHandoverPreviewData(preview);
        const taskList = preview.tasks || [];
        const docList = preview.pendingDocs || [];
        setSelectedTaskIds(taskList.map((t) => t._id));
        setSelectedDocIds(docList.map((d) => d._id));
        setHandoverActiveTab(taskList.length === 0 && docList.length > 0 ? "docs" : "tasks");
      }
    } catch (err) {
      console.error("Lỗi preview bàn giao:", err);
      message.error("Không thể kiểm tra dữ liệu công việc bàn giao.");
    } finally {
      setHandoverLoading(false);
    }
  };

  // Thực hiện bàn giao
  const handleConfirmHandover = async (values) => {
    if (!handoverTargetUser) return;
    if (selectedTaskIds.length === 0 && selectedDocIds.length === 0) {
      message.warning("Vui lòng chọn ít nhất một công việc hoặc văn bản cần bàn giao!");
      return;
    }
    try {
      setHandoverLoading(true);
      const res = await executeHandover({
        fromUserId: handoverTargetUser._id,
        toUserId: values.toUserId,
        reason: values.reason,
        transferTasks: selectedTaskIds.length > 0,
        transferDocuments: selectedDocIds.length > 0,
        taskIds: selectedTaskIds,
        docIds: selectedDocIds,
      });
      if (res.success) {
        message.success(res.message || "Bàn giao thành công!");
        setIsHandoverModalVisible(false);
        setHandoverTargetUser(null);
        setHandoverPreviewData(null);
        setSelectedTaskIds([]);
        setSelectedDocIds([]);
      } else {
        message.error(res.message || "Bàn giao thất bại.");
      }
    } catch (err) {
      console.error("Lỗi thực hiện bàn giao:", err);
      message.error(err?.response?.data?.message || err.message || "Lỗi khi thực hiện bàn giao.");
    } finally {
      setHandoverLoading(false);
    }
  };

  // Xử lý thay đổi bộ lọc
  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  // Áp dụng bộ lọc
  const applyFilters = useMemo(() => {
    let filtered = [...allUsers];

    if (filters.name) {
      const searchName = removeVietnameseTones(filters.name.toLowerCase());
      filtered = filtered.filter((user) =>
        removeVietnameseTones(user.name?.toLowerCase() || "").includes(searchName)
      );
    }

    if (filters.email) {
      const searchEmail = removeVietnameseTones(filters.email.toLowerCase());
      filtered = filtered.filter((user) =>
        removeVietnameseTones(user.email?.toLowerCase() || "").includes(searchEmail)
      );
    }

    if (filters.mobile) {
      const searchMobile = removeVietnameseTones(filters.mobile);
      filtered = filtered.filter((user) =>
        removeVietnameseTones(user.mobile || "").includes(searchMobile)
      );
    }

    if (filters.position) {
      filtered = filtered.filter((user) => {
        const positionId = typeof user.position === 'object' ? user.position?._id : user.position;
        return positionId === filters.position;
      });
    }

    if (filters.department) {
      filtered = filtered.filter((user) => {
        const departmentId = typeof user.department === 'object' ? user.department?._id : user.department;
        return departmentId === filters.department;
      });
    }

    return filtered;
  }, [allUsers, filters]);

  // Cập nhật danh sách người dùng khi filter hoặc allUsers thay đổi
  useEffect(() => {
    setUsers(applyFilters);
  }, [applyFilters]);

  // Chỉ reset pagination về trang 1 khi người dùng thay đổi bộ lọc
  useEffect(() => {
    setPagination(prev => ({
      ...prev,
      current: 1,
    }));
  }, [filters]);

  // Xử lý tìm kiếm
  const handleSearch = () => {
    // Filter đã được áp dụng tự động qua useMemo
  };

  // Đặt lại bộ lọc
  const handleResetFilters = () => {
    setFilters({
      name: "",
      email: "",
      mobile: "",
      position: null,
      department: null,
    });
    setUsers(allUsers);
  };

  // Cấu hình bảng
  const columns = [
    {
      title: "STT",
      key: "stt",
      width: 60,
      align: "center",
      render: (text, record, index) => (pagination.current - 1) * pagination.pageSize + index + 1,
    },
    { title: "Họ tên", dataIndex: "name", key: "name" },
    { title: "Email", dataIndex: "email", key: "email", render: (email) => email || "Chưa có" },
    { title: "Số Điện Thoại", dataIndex: "mobile", key: "mobile" },
    {
      title: "Ngày sinh",
      dataIndex: "birthDate",
      key: "birthDate",
      width: 115,
      render: (val) => val || <span className="text-gray-400 italic">Chưa có</span>,
    },
    {
      title: "Chức vụ Đảng",
      dataIndex: "partyPosition",
      key: "partyPosition",
      width: 145,
      render: (val) => val || <span className="text-gray-400 italic">Chưa có</span>,
    },
    {
      title: "Chức vụ đoàn thể",
      dataIndex: "unionPosition",
      key: "unionPosition",
      width: 155,
      render: (val) => val || <span className="text-gray-400 italic">Chưa có</span>,
    },
    {
      title: "Chức vụ",
      dataIndex: ["position", "positionName"],
      key: "position",
      render: (positionName) => positionName || "Không có",
      width: 180,
    },
    {
      title: "Phòng ban",
      dataIndex: ["department", "departmentName"],
      key: "department",
      render: (departmentName) => departmentName || "Không có",
      width: 200,
    },
    { 
      title: "Vai Trò", 
      dataIndex: "role", 
      key: "role", 
      render: (role) => {
        if (!role) return <span className="text-gray-400 italic">Chưa gán vai trò</span>;
        if (role === "admin") {
          return <Tag color="red" className="font-semibold">Quản trị viên (Admin)</Tag>;
        }
        if (role === "bgh") {
          return <Tag color="gold" className="font-semibold">Ban Giám hiệu</Tag>;
        }
        const roleObj = displayRoles.find(r => r._id === role);
        return roleObj ? roleObj.name : role;
      } 
    },
    {
      title: "Trạng thái",
      key: "status",
      width: 135,
      align: "center",
      render: (_, record) => {
        const isActive = !!record.role;
        return (
          <div className="flex items-center justify-center gap-1.5">
            <Switch
              size="small"
              checked={isActive}
              disabled={!hasPermission()}
              onChange={(checked) => handleToggleUserStatus(record, checked)}
            />
            <span className={`text-xs font-semibold ${isActive ? "text-emerald-600" : "text-gray-400"}`}>
              {isActive ? "Hoạt động" : "Đã tắt"}
            </span>
          </div>
        );
      },
    },
    {
      title: "Hành Động",
      key: "action",
      className: "action-col",
      fixed: "right",
      align: "center",
      width: 170,
      render: (_, record) =>
        hasPermission() && (
          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            <Tooltip title="Chỉnh sửa thông tin">
              <Button
                type="primary"
                size="small"
                icon={<EditOutlined />}
                onClick={() => handleEdit(record)}
                className="rounded text-xs px-2 flex items-center justify-center h-7 shadow-xs"
              >
                <span className="hidden sm:inline text-xs ml-0.5">Sửa</span>
              </Button>
            </Tooltip>
            {(currentUserRole === "admin" || currentUserRole === "manager") && (
              <Tooltip title="Bàn giao công việc & văn bản tự động">
                <Button 
                  type="default"
                  size="small"
                  icon={<SwapOutlined />} 
                  onClick={() => handleOpenHandover(record)} 
                  className="rounded text-xs px-2 flex items-center justify-center h-7 text-purple-600 border-purple-300 hover:text-purple-700 hover:border-purple-500 bg-purple-50/40"
                >
                  <span className="hidden sm:inline text-xs ml-0.5">Bàn giao</span>
                </Button>
              </Tooltip>
            )}
            {(currentUserRole === "admin" || currentUserRole === "manager") && (
              <Tooltip title="Xóa tài khoản">
                <Button
                  type="default"
                  danger
                  size="small"
                  icon={<DeleteOutlined />}
                  onClick={() => handleDelete(record._id)}
                  className="rounded text-xs px-2 flex items-center justify-center h-7"
                >
                  <span className="hidden sm:inline text-xs ml-0.5">Xóa</span>
                </Button>
              </Tooltip>
            )}
          </div>
        ),
    },
  ];

  return (
    <div className="p-2 sm:p-4 md:p-6 bg-gray-50 min-h-screen">
      <h2 className="text-lg sm:text-xl md:text-2xl font-bold text-gray-800 mb-3 sm:mb-4 md:mb-6 text-center">
        Danh Sách Người Dùng
      </h2>
      <div className="mb-4 flex flex-col md:flex-row justify-between items-stretch md:items-center gap-2 md:gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/CreateUser">
            <Button type="primary" icon={<UserAddOutlined />} className="rounded-md">
              Tạo tài khoản
            </Button>
          </Link>
          <Upload
            accept=".xlsx,.xls"
            showUploadList={false}
            beforeUpload={handleFileUpload}
          >
            <Button icon={<UploadOutlined />} className="rounded-md bg-amber-500 hover:bg-amber-600 text-white border-none">
              Nhập từ Excel
            </Button>
          </Upload>
          <Button
            icon={<DownloadOutlined />}
            onClick={handleDownloadTemplate}
            className="rounded-md text-blue-600 border-blue-400 hover:bg-blue-50"
          >
            Tải file mẫu Excel
          </Button>
          {hasPermission() && (
            <Tooltip title="Rà soát toàn bộ người dùng và tự động gán đúng vai trò theo chức vụ (Cấp trưởng, Cấp phó, GV-VC)">
              <Button
                icon={<ReloadOutlined spin={syncingRoles} />}
                onClick={handleAutoSyncRoles}
                loading={syncingRoles}
                className="rounded-md bg-indigo-600 hover:bg-indigo-500 text-white border-none shadow-sm"
              >
                Đồng bộ vai trò
              </Button>
            </Tooltip>
          )}
        </div>
        <div>
          <Button
            type="primary"
            icon={<FileExcelOutlined />}
            onClick={handleExportExcel}
            style={{ backgroundColor: "#52c41a" }}
            className="rounded-md w-full md:w-auto"
          >
            Xuất Excel ({users.length})
          </Button>
        </div>
      </div>

      {/* Form lọc */}
      <Card className="mb-4 md:mb-6 p-3 md:p-4 shadow-sm rounded-lg border border-gray-200">
        <FilterFormWrapper onSearch={handleSearch}>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4 items-end">
            <Input
              placeholder="Tìm theo tên"
              value={filters.name}
              onChange={(e) => handleFilterChange("name", e.target.value)}
              className="w-full rounded-md"
              allowClear
            />
            <Input
              placeholder="Tìm theo email"
              value={filters.email}
              onChange={(e) => handleFilterChange("email", e.target.value)}
              className="w-full rounded-md"
              allowClear
            />
            <Input
              placeholder="Tìm theo số điện thoại"
              value={filters.mobile}
              onChange={(e) => handleFilterChange("mobile", e.target.value)}
              className="w-full rounded-md"
              allowClear
            />
            <Select
              placeholder="Chức vụ"
              value={filters.position}
              onChange={(value) => handleFilterChange("position", value)}
              allowClear
              className="w-full"
              showSearch
              filterOption={(input, option) =>
                String(option?.children ?? "").toLowerCase().includes(String(input ?? "").toLowerCase())
              }
            >
              {positions.map((position) => (
                <Select.Option key={position._id} value={position._id}>
                  {position.name}
                </Select.Option>
              ))}
            </Select>
            <Select
              placeholder="Phòng ban"
              value={filters.department}
              onChange={(value) => handleFilterChange("department", value)}
              allowClear
              className="w-full"
              showSearch
              filterOption={(input, option) =>
                String(option?.children ?? "").toLowerCase().includes(String(input ?? "").toLowerCase())
              }
            >
              {departments.map((department) => (
                <Select.Option key={department._id} value={department._id}>
                  {department.name}
                </Select.Option>
              ))}
            </Select>
            <div className="flex gap-2 col-span-full sm:col-span-1 justify-end">
              <Tooltip title="Lọc dữ liệu">
                <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch} className="rounded-md">
                  <span className="hidden sm:inline">Lọc</span>
                </Button>
              </Tooltip>
              <Tooltip title="Đặt lại bộ lọc">
                <Button type="default" icon={<ReloadOutlined />} onClick={handleResetFilters} className="rounded-md">
                  <span className="hidden sm:inline">Đặt lại</span>
                </Button>
              </Tooltip>
            </div>
          </div>
        </FilterFormWrapper>
      </Card>
      {loading ? (
        <div className="text-center mt-5">
          <Spin size="large" />
        </div>
      ) : (
        <Table 
          columns={columns} 
          dataSource={users} 
          rowKey="_id" 
          bordered 
          pagination={{
            current: pagination.current,
            pageSize: pagination.pageSize,
            pageSizeOptions: pagination.pageSizeOptions,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total, range) => `${range[0]}-${range[1]} của ${total} người dùng`,
            size: "small",
            responsive: true,
            showLessItems: true,
            onChange: (page, pageSize) => {
              setPagination(prev => ({
                ...prev,
                current: page,
                pageSize: pageSize,
              }));
            },
            onShowSizeChange: (current, size) => {
              setPagination(prev => ({
                ...prev,
                current: 1,
                pageSize: size,
              }));
            },
          }}
          scroll={{ x: 'max-content' }}
          size="small"
        />
      )}

      {/* Modal chỉnh sửa */}
      <Modal
        title="Chỉnh sửa thông tin"
        open={isModalVisible}
        onCancel={() => setIsModalVisible(false)}
        footer={null}
        width="90%"
        style={{ maxWidth: 600 }}
      >
        <Form form={form} onFinish={handleUpdate} layout="vertical">
          <Form.Item name="name" label="Họ tên" rules={[{ required: true, message: "Vui lòng nhập họ tên!" }]}>
            <Input />
          </Form.Item>
          <Form.Item name="email" label="Email">
            <Input />
          </Form.Item>
          <Form.Item name="mobile" label="Số Điện Thoại">
            <Input />
          </Form.Item>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Form.Item name="birthDate" label="Ngày sinh">
              <Input placeholder="DD/MM/YYYY" />
            </Form.Item>
            <Form.Item name="partyPosition" label="Chức vụ Đảng">
              <Input placeholder="VD: Đảng viên, Bí thư..." />
            </Form.Item>
            <Form.Item name="unionPosition" label="Chức vụ đoàn thể">
              <Input placeholder="VD: Công đoàn viên..." />
            </Form.Item>
          </div>
          <Form.Item 
            name="zaloId" 
            label="Zalo User ID (Liên kết Zalo OA)"
            tooltip="ID tài khoản người dùng trên Zalo OA (để nhận thông báo đẩy khi có @mention hoặc văn bản khẩn)"
          >
            <Input placeholder="Nhập Zalo User ID (nếu có)" autoComplete="off" />
          </Form.Item>
          <Form.Item
            name="password"
            label="Mật Khẩu"
            rules={[
              {
                min: 6,
                message: "Mật khẩu phải có ít nhất 6 ký tự!",
              },
            ]}
          >
            <Input.Password placeholder="Nhập mật khẩu mới (để trống nếu không thay đổi)" autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="position"
            label="Chức danh / Chức vụ"
            rules={[{ required: true, message: "Vui lòng chọn Chức danh / Chức vụ!" }]}
          >
            <Select 
              placeholder="Chọn vị trí" 
              loading={positions.length === 0}
              onChange={(posId) => {
                const pos = positions.find(p => p._id === posId);
                const currentRole = form.getFieldValue("role");
                // Chỉ gợi ý nếu chưa có vai trò hoặc vai trò chưa được người dùng chọn
                if (pos && !currentRole) {
                  const code = (pos.code || "").toUpperCase();
                  const name = (pos.name || "").toLowerCase();
                  const isInternalTeam =
                    name.includes("tổ trưởng") ||
                    name.includes("tổ phó") ||
                    name.includes("tổ chuyên môn") ||
                    name.includes("bộ môn") ||
                    name.includes("tổ bộ môn") ||
                    name.includes("tổ công đoàn") ||
                    ["TTCM", "TPCM", "TTBM", "TPBM", "TCM", "BM", "GV", "CV", "NV"].includes(code) ||
                    /^(giảng viên|chuyên viên|nhân viên|viên chức|kế toán|thủ quỹ|văn thư|thư ký)/i.test(name);

                  const isFormer =
                    name.includes("nguyên") ||
                    name.includes("cựu") ||
                    ["NHT", "NPHT"].includes(code);
                  const isBgh =
                    !isFormer &&
                    (["HT", "PHT", "QHT"].includes(code) ||
                      name.includes("quyền hiệu trưởng") ||
                      name.includes("phó hiệu trưởng") ||
                      (name.includes("hiệu trưởng") && !name.includes("trợ lý") && !name.includes("thư ký")));

                  if (isFormer || isInternalTeam) {
                    form.setFieldsValue({ role: "chuyenvien" });
                  } else if (isBgh) {
                    form.setFieldsValue({ role: "bgh" });
                  } else if (["PTK", "PTP", "PBT", "PGD", "PTB"].includes(code) || /^(phó\s+(trưởng|giám đốc|bí thư)|phó\s+trưởng\s+(phòng|khoa|ban|trung tâm))/i.test(name) || (name.includes("phó") && !name.includes("phó hiệu trưởng"))) {
                    form.setFieldsValue({ role: "cappho" });
                  } else if (["TP", "TK", "GD", "BT", "TB"].includes(code) || /^(trưởng\s+(phòng|khoa|ban|trung tâm|trạm)|giám đốc|bí thư\s+đoàn)/i.test(name) || name.includes("trưởng phòng") || name.includes("trưởng khoa") || name.includes("trưởng ban") || name.includes("trưởng trung tâm")) {
                    form.setFieldsValue({ role: "staff" });
                  } else {
                    form.setFieldsValue({ role: "chuyenvien" });
                  }
                }
              }}

            >
              {positions.map((position) => (
                <Select.Option key={position._id} value={position._id}>
                  {position.name}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item
            name="department"
            label="Phòng Ban"
            rules={[{ required: true, message: "Vui lòng chọn phòng ban!" }]}
          >
            <Select placeholder="Chọn phòng ban" loading={departments.length === 0}>
              {departments.map((department) => (
                <Select.Option key={department._id} value={department._id}>
                  {department.name}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="role" label="Vai Trò" rules={[{ required: true, message: "Vui lòng chọn vai trò!" }]}>
            <Select placeholder="Chọn vai trò">
              {assignableRoles.map((role) => (
                <Select.Option key={role._id} value={role._id}>
                  {role.name}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="description" label="Mô Tả">
            <Input.TextArea rows={4} />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={updating}>
              {updating ? "Đang cập nhật..." : "Cập nhật"}
            </Button>
            <Button style={{ marginLeft: 8 }} disabled={updating} onClick={() => setIsModalVisible(false)}>
              Hủy
            </Button>
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal khôi phục */}
      <Modal
        title="Kích hoạt người dùng"
        open={isRestoreModalVisible}
        onCancel={() => setIsRestoreModalVisible(false)}
        footer={null}
      >
        <Form form={restoreForm} onFinish={handleRestore} layout="vertical">
          <Form.Item
            name="role"
            label="Vai Trò"
            rules={[{ required: true, message: "Vui lòng chọn vai trò!" }]}
          >
            <Select placeholder="Chọn vai trò">
              {assignableRoles.map((role) => (
                <Select.Option key={role._id} value={role._id}>
                  {role.name}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit">
              Kích hoạt
            </Button>
            <Button style={{ marginLeft: 8 }} onClick={() => setIsRestoreModalVisible(false)}>
              Hủy
            </Button>
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal xem trước và xác nhận Import Excel */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-base font-bold text-blue-700">
            <FileExcelOutlined className="text-green-600" />
            Xem Trước Dữ Liệu Import Người Dùng
          </div>
        }
        open={isImportModalVisible}
        onCancel={() => {
          setIsImportModalVisible(false);
          setParsedUsers([]);
        }}
        width={1000}
        footer={[
          <Button
            key="cancel"
            onClick={() => {
              setIsImportModalVisible(false);
              setParsedUsers([]);
            }}
          >
            Hủy
          </Button>,
          <Button
            key="import"
            type="primary"
            loading={importLoading}
            disabled={importSummary.valid === 0}
            onClick={handleExecuteImport}
            style={{ backgroundColor: "#1890ff" }}
          >
            Xác nhận Import ({importSummary.valid} người dùng hợp lệ)
          </Button>,
        ]}
      >
        <div className="space-y-3">
          <Alert
            message={
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <span>
                  Tổng số dòng trong file: <b>{importSummary.total}</b>
                </span>
                <span className="text-green-600 font-semibold">
                  Hợp lệ: <b>{importSummary.valid}</b>
                </span>
                <span className="text-red-600 font-semibold">
                  Không hợp lệ: <b>{importSummary.invalid}</b>
                </span>
              </div>
            }
            type={importSummary.invalid > 0 ? "warning" : "success"}
            showIcon
          />

          <Table
            dataSource={parsedUsers}
            rowKey="key"
            size="small"
            bordered
            pagination={{ pageSize: 10, showLessItems: true, responsive: true }}
            scroll={{ x: 850 }}
            columns={[
              {
                title: "Dòng",
                dataIndex: "rowNumber",
                key: "rowNumber",
                width: 60,
                align: "center",
              },
              {
                title: "Trạng thái",
                key: "status",
                width: 110,
                align: "center",
                render: (_, r) =>
                  r.isValid ? (
                    <Tag color="success" icon={<CheckCircleOutlined />}>
                      Hợp lệ
                    </Tag>
                  ) : (
                    <Tooltip title={r.errors.join("; ")}>
                      <Tag color="error" icon={<CloseCircleOutlined />} className="cursor-pointer">
                        Lỗi ({r.errors.length})
                      </Tag>
                    </Tooltip>
                  ),
              },
              {
                title: "Họ và tên",
                dataIndex: "name",
                key: "name",
                render: (n, r) => (
                  <span className={!r.name ? "text-red-500 italic" : "font-medium"}>
                    {n || "Thiếu tên"}
                  </span>
                ),
              },
              {
                title: "Email",
                dataIndex: "email",
                key: "email",
                render: (e, r) => (
                  <span className={!r.email || r.errors.some((err) => err.includes("Email")) ? "text-red-500" : ""}>
                    {e || "Thiếu email"}
                  </span>
                ),
              },
              {
                title: "Số ĐT",
                dataIndex: "mobile",
                key: "mobile",
              },
              {
                title: "Đơn vị / Phòng ban",
                dataIndex: "departmentName",
                key: "departmentName",
                render: (d, r) => (
                  <span className={!r.department ? "text-red-500" : ""}>
                    {d || "Chưa xác định"}
                  </span>
                ),
              },
              {
                title: "Chức vụ",
                dataIndex: "positionName",
                key: "positionName",
                render: (p, r) => (
                  <span className={!r.position ? "text-red-500" : ""}>
                    {p || "Chưa xác định"}
                  </span>
                ),
              },
              {
                title: "Vai trò",
                dataIndex: "roleName",
                key: "roleName",
                width: 110,
                align: "center",
              },
              {
                title: "Chi tiết lỗi",
                key: "errors",
                render: (_, r) =>
                  r.errors && r.errors.length > 0 ? (
                    <span className="text-red-500 text-xs">{r.errors.join(", ")}</span>
                  ) : (
                    <span className="text-green-600 text-xs">Sẵn sàng</span>
                  ),
              },
            ]}
          />
        </div>
      </Modal>

      {/* Modal Bàn giao công việc tự động (Handover Assistant) */}
      <Modal
        title={
          <div className="flex items-center gap-2 text-indigo-900">
            <SwapOutlined className="text-lg text-purple-600" />
            <span className="font-bold text-base">Trợ Lý Bàn Giao Nhiệm Vụ & Văn Bản Tự Động</span>
          </div>
        }
        open={isHandoverModalVisible}
        onCancel={() => {
          setIsHandoverModalVisible(false);
          setHandoverTargetUser(null);
          setHandoverPreviewData(null);
          setSelectedTaskIds([]);
          setSelectedDocIds([]);
          setHandoverDeadlineFilter("ALL");
          setHandoverDeadlineRange(null);
        }}
        footer={null}
        width={920}
        destroyOnClose
      >
        <Spin spinning={handoverLoading} tip="Đang phân tích và xử lý bàn giao...">
          {handoverTargetUser && (
            <div className="space-y-4 pt-2">
              <Alert
                type="info"
                showIcon
                message={
                  <span>
                    Bàn giao nhiệm vụ đang xử lý của nhân sự: <b>{handoverTargetUser.name}</b> ({handoverTargetUser.email})
                  </span>
                }
                description="Chọn các công việc (Task) chưa hoàn thành và văn bản (Document) cần chuyển giao sang nhân sự mới tiếp nhận, hệ thống sẽ ghi vết lịch sử rõ ràng."
              />

              {/* Thống kê tồn đọng (bấm để chuyển tab danh sách) */}
              <div className="grid grid-cols-2 gap-3">
                <Card
                  size="small"
                  onClick={() => setHandoverActiveTab("tasks")}
                  className={`cursor-pointer transition-all bg-amber-50/60 border-amber-200 ${
                    handoverActiveTab === "tasks" ? "ring-2 ring-amber-400" : "hover:border-amber-300"
                  }`}
                >
                  <div className="text-xs text-amber-800 font-medium">📋 Công việc đang phụ trách / phối hợp:</div>
                  <div className="text-xl font-bold text-amber-700 mt-1">
                    {selectedTaskIds.length}/{handoverPreviewData ? handoverPreviewData.activeTasksCount : 0}{" "}
                    <span className="text-xs font-normal">công việc được chọn</span>
                  </div>
                </Card>
                <Card
                  size="small"
                  onClick={() => setHandoverActiveTab("docs")}
                  className={`cursor-pointer transition-all bg-blue-50/60 border-blue-200 ${
                    handoverActiveTab === "docs" ? "ring-2 ring-blue-400" : "hover:border-blue-300"
                  }`}
                >
                  <div className="text-xs text-blue-800 font-medium">📄 Văn bản đang theo dõi xử lý:</div>
                  <div className="text-xl font-bold text-blue-700 mt-1">
                    {selectedDocIds.length}/{handoverPreviewData ? handoverPreviewData.pendingDocsCount : 0}{" "}
                    <span className="text-xs font-normal">văn bản được chọn</span>
                  </div>
                </Card>
              </div>

              {/* Danh sách cho phép tick chọn Công việc / Văn bản cần bàn giao */}
              {handoverPreviewData && (() => {
                const term = handoverSearch.trim().toLowerCase();
                const termNoAccent = removeVietnameseTones(term);

                const matchesDeadline = (dateVal) => {
                  if (handoverDeadlineFilter === "ALL") return true;
                  if (handoverDeadlineFilter === "NO_DEADLINE") return !dateVal;
                  if (!dateVal) return false;
                  const d = dayjs(dateVal);
                  const now = dayjs();
                  if (handoverDeadlineFilter === "OVERDUE") {
                    return d.endOf("day").isBefore(now);
                  }
                  if (handoverDeadlineFilter === "DUE_7_DAYS") {
                    return !d.endOf("day").isBefore(now.startOf("day")) && !d.startOf("day").isAfter(now.add(7, "day").endOf("day"));
                  }
                  if (handoverDeadlineFilter === "THIS_MONTH") {
                    return d.isSame(now, "month");
                  }
                  if (handoverDeadlineFilter === "RANGE" && handoverDeadlineRange?.[0] && handoverDeadlineRange?.[1]) {
                    return !d.isBefore(handoverDeadlineRange[0].startOf("day")) && !d.isAfter(handoverDeadlineRange[1].endOf("day"));
                  }
                  return true;
                };

                const allTaskList = handoverPreviewData.tasks || [];
                const filteredTasks = allTaskList.filter((t) => {
                  if (!matchesDeadline(t.endDate)) return false;
                  if (!term) return true;
                  const text = `${t.title || ""} ${t.status || ""}`.toLowerCase();
                  return text.includes(term) || removeVietnameseTones(text).includes(termNoAccent);
                });

                const allDocList = handoverPreviewData.pendingDocs || [];
                const filteredDocs = allDocList.filter((d) => {
                  if (!matchesDeadline(d.deadlineDay)) return false;
                  if (!term) return true;
                  const text = `${d.docCode || ""} ${d.docNum || ""} ${d.shortDescription || ""}`.toLowerCase();
                  return text.includes(term) || removeVietnameseTones(text).includes(termNoAccent);
                });

                const isTasksTab = handoverActiveTab === "tasks";
                const currentFilteredIds = (isTasksTab ? filteredTasks : filteredDocs).map((item) => item._id);
                const selectedSet = new Set(isTasksTab ? selectedTaskIds : selectedDocIds);

                const handleSelectFiltered = () => {
                  if (isTasksTab) {
                    setSelectedTaskIds((prev) => Array.from(new Set([...prev, ...currentFilteredIds])));
                  } else {
                    setSelectedDocIds((prev) => Array.from(new Set([...prev, ...currentFilteredIds])));
                  }
                };

                const handleDeselectFiltered = () => {
                  const removeSet = new Set(currentFilteredIds);
                  if (isTasksTab) {
                    setSelectedTaskIds((prev) => prev.filter((id) => !removeSet.has(id)));
                  } else {
                    setSelectedDocIds((prev) => prev.filter((id) => !removeSet.has(id)));
                  }
                };

                const handoverPagination = {
                  pageSize: handoverPageSize,
                  size: "small",
                  showSizeChanger: true,
                  pageSizeOptions: ["5", "10", "20", "50", "100"],
                  onShowSizeChange: (_, size) => setHandoverPageSize(size),
                  showTotal: (total, range) => `${range[0]}-${range[1]} / ${total} mục`,
                };

                const renderDeadlineCell = (d) => {
                  if (!d) return <span className="text-slate-400">—</span>;
                  const dt = dayjs(d);
                  const isOverdue = dt.endOf("day").isBefore(dayjs());
                  return (
                    <span className={isOverdue ? "text-red-600 font-semibold text-xs" : "text-slate-700 text-xs"}>
                      {dt.format("DD/MM/YYYY")}
                    </span>
                  );
                };

                return (
                  <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/60 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                        <Input
                          size="small"
                          allowClear
                          prefix={<SearchOutlined className="text-slate-400" />}
                          placeholder={isTasksTab ? "Tìm tên công việc..." : "Tìm số hiệu, trích yếu văn bản..."}
                          value={handoverSearch}
                          onChange={(e) => setHandoverSearch(e.target.value)}
                          className="w-full sm:w-52"
                        />
                        <Select
                          size="small"
                          value={handoverDeadlineFilter}
                          onChange={(val) => {
                            setHandoverDeadlineFilter(val);
                            if (val !== "RANGE") setHandoverDeadlineRange(null);
                          }}
                          className="w-44"
                        >
                          <Select.Option value="ALL">Tất cả hạn xử lý</Select.Option>
                          <Select.Option value="OVERDUE">Quá hạn xử lý</Select.Option>
                          <Select.Option value="DUE_7_DAYS">Hạn trong 7 ngày tới</Select.Option>
                          <Select.Option value="THIS_MONTH">Hạn trong tháng này</Select.Option>
                          <Select.Option value="NO_DEADLINE">Chưa có hạn xử lý</Select.Option>
                          <Select.Option value="RANGE">Theo khoảng ngày...</Select.Option>
                        </Select>
                        {handoverDeadlineFilter === "RANGE" && (
                          <DatePicker.RangePicker
                            size="small"
                            format="DD/MM/YYYY"
                            value={handoverDeadlineRange}
                            onChange={(dates) => setHandoverDeadlineRange(dates)}
                            placeholder={["Từ ngày", "Đến ngày"]}
                            className="w-56"
                          />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button size="small" onClick={handleSelectFiltered} disabled={currentFilteredIds.length === 0}>
                          Chọn tất cả ({currentFilteredIds.length})
                        </Button>
                        <Button
                          size="small"
                          onClick={handleDeselectFiltered}
                          disabled={currentFilteredIds.filter((id) => selectedSet.has(id)).length === 0}
                        >
                          Bỏ chọn
                        </Button>
                      </div>
                    </div>

                    <Tabs
                      activeKey={handoverActiveTab}
                      onChange={setHandoverActiveTab}
                      size="small"
                      items={[
                        {
                          key: "tasks",
                          label: `Công việc (${selectedTaskIds.length}/${allTaskList.length})`,
                          children: (
                            <Table
                              size="small"
                              rowKey="_id"
                              dataSource={filteredTasks}
                              pagination={handoverPagination}
                              scroll={{ y: 320 }}
                              locale={{ emptyText: "Không có công việc tồn đọng nào" }}
                              rowSelection={{
                                selectedRowKeys: selectedTaskIds,
                                onChange: (keys) => setSelectedTaskIds(keys),
                                preserveSelectedRowKeys: true,
                              }}
                              columns={[
                                {
                                  title: "Tên công việc",
                                  dataIndex: "title",
                                  key: "title",
                                  render: (val) => <span className="text-xs font-medium text-slate-800">{val}</span>,
                                },
                                {
                                  title: "Trạng thái",
                                  dataIndex: "status",
                                  key: "status",
                                  width: 115,
                                  render: (st) => (
                                    <Tag color={st === "IN_PROGRESS" ? "blue" : "orange"} className="text-[11px] m-0">
                                      {st === "IN_PROGRESS" ? "Đang thực hiện" : "Chờ thực hiện"}
                                    </Tag>
                                  ),
                                },
                                {
                                  title: "Hạn xử lý",
                                  dataIndex: "endDate",
                                  key: "endDate",
                                  width: 105,
                                  sorter: (a, b) => new Date(a.endDate || 0) - new Date(b.endDate || 0),
                                  render: renderDeadlineCell,
                                },
                              ]}
                            />
                          ),
                        },
                        {
                          key: "docs",
                          label: `Văn bản (${selectedDocIds.length}/${allDocList.length})`,
                          children: (
                            <Table
                              size="small"
                              rowKey="_id"
                              dataSource={filteredDocs}
                              pagination={handoverPagination}
                              scroll={{ y: 320 }}
                              locale={{ emptyText: "Không có văn bản đang theo dõi xử lý nào" }}
                              rowSelection={{
                                selectedRowKeys: selectedDocIds,
                                onChange: (keys) => setSelectedDocIds(keys),
                                preserveSelectedRowKeys: true,
                              }}
                              columns={[
                                {
                                  title: "Số hiệu",
                                  dataIndex: "docCode",
                                  key: "docCode",
                                  width: 130,
                                  render: (val, r) => (
                                    <span className="text-xs font-semibold text-blue-700">
                                      {val || (r.docNum ? `Số ${r.docNum}` : "—")}
                                    </span>
                                  ),
                                },
                                {
                                  title: "Trích yếu nội dung",
                                  dataIndex: "shortDescription",
                                  key: "shortDescription",
                                  render: (val) => (
                                    <span className="text-xs text-slate-700 line-clamp-2">{val || "Không có trích yếu"}</span>
                                  ),
                                },
                                {
                                  title: "Hạn xử lý",
                                  dataIndex: "deadlineDay",
                                  key: "deadlineDay",
                                  width: 105,
                                  sorter: (a, b) => new Date(a.deadlineDay || 0) - new Date(b.deadlineDay || 0),
                                  render: renderDeadlineCell,
                                },
                              ]}
                            />
                          ),
                        },
                      ]}
                    />
                  </div>
                );
              })()}

              {/* Form bàn giao */}
              <Form form={handoverForm} layout="vertical" onFinish={handleConfirmHandover}>
                <Form.Item
                  name="toUserId"
                  label="Nhân sự tiếp nhận bàn giao"
                  rules={[{ required: true, message: "Vui lòng chọn nhân sự tiếp nhận!" }]}
                >
                  <Select
                    placeholder="Chọn nhân sự tiếp nhận công việc..."
                    showSearch
                    optionFilterProp="label"
                    filterOption={(input, option) => {
                      if (!input) return true;
                      const text = String(option?.label || option?.children || "").toLowerCase();
                      const search = input.toLowerCase();
                      return text.includes(search) || removeVietnameseTones(text).includes(removeVietnameseTones(search));
                    }}
                  >
                    {allUsers
                      .filter((u) => u._id !== handoverTargetUser._id && u.role !== null)
                      .map((u) => {
                        const labelStr = `${u.name} (${u.email})${u.position?.positionName ? ` - ${u.position.positionName}` : ""}`;
                        return (
                          <Select.Option key={u._id} value={u._id} label={labelStr}>
                            {labelStr}
                          </Select.Option>
                        );
                      })}
                  </Select>
                </Form.Item>

                <Form.Item
                  name="reason"
                  label="Lý do bàn giao / Quyết định điều động"
                  rules={[{ required: true, message: "Vui lòng nhập lý do bàn giao!" }]}
                >
                  <Input.TextArea
                    rows={3}
                    placeholder="Ví dụ: Bàn giao công tác chuyển đổi vị trí theo Quyết định số 12/QĐ-NSG..."
                  />
                </Form.Item>

                <div className="flex justify-end gap-2 pt-2 border-t">
                  <Button onClick={() => setIsHandoverModalVisible(false)} disabled={handoverLoading}>
                    Hủy
                  </Button>
                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={handoverLoading}
                    disabled={selectedTaskIds.length === 0 && selectedDocIds.length === 0}
                    icon={<SwapOutlined />}
                    className="bg-purple-600 hover:bg-purple-700"
                  >
                    Xác nhận Bàn giao ({selectedTaskIds.length} việc, {selectedDocIds.length} văn bản)
                  </Button>
                </div>
              </Form>
            </div>
          )}
        </Spin>
      </Modal>
    </div>
  );
};

export default UserListPage;