import axiosInstance from "./axiosInstance";

export const getPhuLuc1BRecords = async (params = {}) => {
  try {
    const res = await axiosInstance.get("/api/pl1b", { params });
    return res.data;
  } catch (error) {
    throw error.response?.data || error;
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
