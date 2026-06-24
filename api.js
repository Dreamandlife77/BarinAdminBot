import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

const API = axios.create({
  baseURL: process.env.BACKEND_URL,
});

export const saveMission = async (data) => {
  return API.post("/api/admin/missions", data);
};