import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || '/api/v1';

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('mm_access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original?._retry && !String(original?.url || '').includes('/auth/')) {
      const refresh = localStorage.getItem('mm_refresh_token');
      if (refresh && !isRefreshing) {
        isRefreshing = true;
        original._retry = true;
        try {
          const res = await axios.post(`${API_URL}/auth/refresh`, { refresh_token: refresh });
          const newAccess = res.data?.access_token;
          if (newAccess) {
            localStorage.setItem('mm_access_token', newAccess);
            original.headers.Authorization = `Bearer ${newAccess}`;
            isRefreshing = false;
            return api(original);
          }
        } catch {
          localStorage.removeItem('mm_access_token');
          localStorage.removeItem('mm_refresh_token');
          window.dispatchEvent(new Event('mm-auth-required'));
        }
        isRefreshing = false;
      } else {
        window.dispatchEvent(new Event('mm-auth-required'));
      }
    }
    return Promise.reject(error);
  }
);

export default api;
