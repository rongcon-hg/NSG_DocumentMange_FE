import axiosInstance from "./axiosInstance";

export const getPhuLuc1BRecords = async (params = {}) => {
  try {
    const res = await axiosInstance.get("/api/pl1b", { params });
    return res.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

export const getPendingPhuLuc1BCount = async () => {
  try {
    const res = await axiosInstance.get("/api/pl1b/pending-count");
    return res.data;
  } catch (error) {
    return { success: false, count: 0 };
  }
};

export const saveOrSubmitPhuLuc1B = async (payload) => {
  try {
    const res = await axiosInstance.post("/api/pl1b/submit", payload);
    return res.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

export const approvePhuLuc1B = async (payload) => {
  try {
    const res = await axiosInstance.post("/api/pl1b/approve", payload);
    return res.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

export const undoApprovePhuLuc1B = async (payload) => {
  try {
    const res = await axiosInstance.post("/api/pl1b/undo-approve", payload);
    return res.data;
  } catch (error) {
    throw error.response?.data || error;
  }
};

export const markPhuLuc1BNotificationsRead = async () => {
  try {
    const res = await axiosInstance.post("/api/pl1b/mark-read");
    return res.data;
  } catch (error) {
    return { success: false, modifiedCount: 0 };
  }
};
