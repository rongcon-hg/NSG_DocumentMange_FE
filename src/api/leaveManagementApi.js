import axiosInstance from "./axiosInstance";

export const getLeaveSummary = async (params = {}) => {
  const response = await axiosInstance.get("/api/leave-management/summary", { params });
  return response.data;
};

export const upsertLeaveQuota = async (userId, payload) => {
  const response = await axiosInstance.put(`/api/leave-management/quota/${userId}`, payload);
  return response.data;
};

export const syncQuotasByLaborLaw = async (year) => {
  const response = await axiosInstance.post("/api/leave-management/quota/sync", { year });
  return response.data;
};

export const getLeaveRequests = async (params = {}) => {
  const response = await axiosInstance.get("/api/leave-management/requests", { params });
  return response.data;
};

export const parseLeaveFormWithAI = async (file) => {
  const formData = new FormData();
  formData.append("file", file);
  const response = await axiosInstance.post("/api/leave-management/parse-ai", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 90000,
  });
  return response.data;
};

export const createLeaveRequest = async (formData) => {
  const response = await axiosInstance.post("/api/leave-management/requests", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 90000,
  });
  return response.data;
};

export const updateLeaveRequest = async (id, formData) => {
  const response = await axiosInstance.put(`/api/leave-management/requests/${id}`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 90000,
  });
  return response.data;
};

export const deleteLeaveRequest = async (id) => {
  const response = await axiosInstance.delete(`/api/leave-management/requests/${id}`);
  return response.data;
};

export const exportLeaveExcel = async (params = {}) => {
  const response = await axiosInstance.get("/api/leave-management/export", {
    params,
    responseType: "blob",
  });
  return response.data;
};

export const fetchLeaveAttachmentBlob = async (id, download = false) => {
  const response = await axiosInstance.get(`/api/leave-management/requests/${id}/attachment`, {
    params: download ? { download: "1" } : {},
    responseType: "blob",
  });
  return response;
};
