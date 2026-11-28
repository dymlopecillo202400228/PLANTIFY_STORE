import axios from "axios";

const API_URL = (
    import.meta.env.VITE_API_BASE_URL ||
    import.meta.env.VITE_API_URL ||
    "http://localhost:5000/api/v1"
).trim().replace(/\/+$/, "");

const api = axios.create({
    baseURL: /\/api(?:\/v1)?$/.test(API_URL)
        ? API_URL
        : `${API_URL}/api/v1`,

    timeout: 90000,

    headers: {
        "Content-Type": "application/json"
    }
});

api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem("token");

        const method = (config.method || "get").toLowerCase();

        const requestUrl = (config.url || "").split("?")[0];

        const isPublicRequest =
            method === "get" &&
            /^\/(products|categories)(\/[^/]+)?\/?$/.test(requestUrl);

        if (!navigator.onLine && !isPublicRequest) {
            return Promise.reject(
                new Error("Offline mode: this action requires internet.")
            );
        }

        if (token && !isPublicRequest) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        if (config.data instanceof FormData) {
            if (typeof config.headers.delete === "function") {
                config.headers.delete("Content-Type");
            } else {
                delete config.headers["Content-Type"];
            }
        }

        return config;
    },

    (error) => {
        return Promise.reject(error);
    }
);

api.interceptors.response.use(
    (response) => {
        return response;
    },

    (error) => {
        if (
            axios.isCancel(error) ||
            error.code === "ERR_CANCELED" ||
            error.name === "CanceledError"
        ) {
            return Promise.reject(error);
        }

        const status = error.response?.status;
        const responseData = error.response?.data;

        if (
            responseData?.error?.message &&
            !responseData.message
        ) {
            responseData.message = responseData.error.message;
        }

        const requestUrl = error.config?.url || "";

        const isAuthRequest =
            requestUrl.includes("/auth/login") ||
            requestUrl.includes("/auth/register");

        const requestToken =
            error.config?.headers?.get?.("Authorization") ||
            error.config?.headers?.Authorization;

        const currentToken =
            localStorage.getItem("token");

        if (
            status === 401 &&
            !isAuthRequest &&
            currentToken &&
            requestToken === `Bearer ${currentToken}`
        ) {
            localStorage.removeItem("token");
            localStorage.removeItem("user");
            localStorage.removeItem("plantify_token");
            localStorage.removeItem("plantify_user");
            localStorage.removeItem("plantify_session");

            window.dispatchEvent(
                new Event("plantify:session-expired")
            );
        }

        if (!navigator.onLine) {
            return Promise.reject(error);
        }

        if (
            error.code === "ECONNABORTED" ||
            error.code === "ETIMEDOUT"
        ) {
            console.error("API request timed out.");
        } else if (error.code === "ERR_NETWORK") {
            console.error(
                "API connection failed. Check your backend and CORS configuration."
            );
        } else {
            console.error(
                "API ERROR:",
                responseData?.message ||
                error.message
            );
        }

        return Promise.reject(error);
    }
);

export default api;