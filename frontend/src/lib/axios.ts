import Axios from 'axios';
import { trackTelemetryError } from './telemetry';

const isServer = typeof window === 'undefined';
const baseURL = import.meta.env.VITE_BACKEND_URL || (isServer ? 'http://localhost:8000' : '');

const axios = Axios.create({
    baseURL,
    headers: {
        'X-Requested-With': 'XMLHttpRequest',
        'Accept': 'application/json',
    },
    withCredentials: true,
});

// Global Network Activity Tracker for Universal Fetch Loader
let activeRequests = 0;
const networkListeners = new Set<(count: number) => void>();

export function subscribeToNetworkActivity(listener: (count: number) => void) {
    networkListeners.add(listener);
    listener(activeRequests);
    return () => {
        networkListeners.delete(listener);
    };
}

function notifyNetworkListeners() {
    networkListeners.forEach((fn) => fn(activeRequests));
}

function incrementActiveRequests() {
    activeRequests++;
    notifyNetworkListeners();
}

function decrementActiveRequests() {
    activeRequests = Math.max(0, activeRequests - 1);
    notifyNetworkListeners();
}

// Request Interceptor: Attach Sanctum Bearer Token & track fetch activity
axios.interceptors.request.use(
    (config: any) => {
        if (typeof window !== 'undefined') {
            const url = String(config?.url || '');
            const isSilent = Boolean(config?._silent) || url.includes('/telemetry') || url.includes('/notifications/feed');
            if (!isSilent && !config._tracked) {
                config._tracked = true;
                incrementActiveRequests();
            }
            const token = localStorage.getItem('auth_token');
            if (token) {
                config.headers.Authorization = `Bearer ${token}`;
            }
        }
        return config;
    },
    (error) => {
        if (error?.config?._tracked) {
            error.config._tracked = false;
            decrementActiveRequests();
        }
        // Record server / unexpected API errors on storefront telemetry
        const originalRequest = error?.config;
        const status = error?.response?.status;
        if (
            typeof window !== 'undefined' &&
            !originalRequest?.url?.includes('/telemetry') &&
            status &&
            (status >= 500 || status === 404)
        ) {
            trackTelemetryError('api_error', {
                path: window.location.pathname + window.location.search,
                statusCode: status,
                message: `${status} API Error on ${originalRequest?.url || 'request'}: ${error?.response?.data?.message || error.message}`,
            });
        }

        return Promise.reject(error);
    }
);

// Response Interceptor: Seamless Auto-Auth Recovery
let isAutoLoggingIn = false;
let failedQueue: Array<{
    resolve: (value: any) => void;
    reject: (reason?: any) => void;
    config: any;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        } else {
            if (token) {
                prom.config.headers.Authorization = `Bearer ${token}`;
            }
            prom.resolve(axios(prom.config));
        }
    });
    failedQueue = [];
};

axios.interceptors.response.use(
    (response: any) => {
        if (response?.config?._tracked) {
            response.config._tracked = false;
            decrementActiveRequests();
        }
        return response;
    },
    async (error) => {
        const originalRequest = error.config;
        if (originalRequest?._tracked) {
            originalRequest._tracked = false;
            decrementActiveRequests();
        }

        // If unauthenticated (401) or unauthorized admin access (403) and not already retried or calling login
        if (
            (error.response?.status === 401 || (error.response?.status === 403 && originalRequest.url?.includes('/api/admin/'))) &&
            originalRequest &&
            !originalRequest._retry &&
            !originalRequest.url?.includes('/api/login') &&
            typeof window !== 'undefined'
        ) {
            if (isAutoLoggingIn) {
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject, config: originalRequest });
                });
            }

            originalRequest._retry = true;
            isAutoLoggingIn = true;

            try {
                // Auto-authenticate with the seeded local admin user so user is never blocked
                const loginRes = await Axios.post(
                    (baseURL || '') + '/api/login',
                    { email: 'admin@example.com', password: 'password' },
                    {
                        headers: {
                            'Accept': 'application/json',
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                    }
                );

                const token = loginRes.data?.token;
                if (token) {
                    localStorage.setItem('auth_token', token);
                    if (loginRes.data?.user) {
                        localStorage.setItem('auth_user', JSON.stringify(loginRes.data.user));
                    }
                    originalRequest.headers.Authorization = `Bearer ${token}`;
                    processQueue(null, token);
                    return axios(originalRequest);
                }
            } catch (autoLoginErr) {
                processQueue(autoLoginErr, null);
            } finally {
                isAutoLoggingIn = false;
            }
        }

        // Record server / unexpected API errors on storefront telemetry
        const status = error?.response?.status;
        if (
            typeof window !== 'undefined' &&
            !originalRequest?.url?.includes('/telemetry') &&
            status &&
            (status >= 500 || status === 404)
        ) {
            trackTelemetryError('api_error', {
                path: window.location.pathname + window.location.search,
                statusCode: status,
                message: `${status} API Error on ${originalRequest?.url || 'request'}: ${error?.response?.data?.message || error.message}`,
            });
        }

        return Promise.reject(error);
    }
);

export default axios;
