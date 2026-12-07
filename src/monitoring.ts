import type { App } from 'vue';
import Monitor from '@moooni/browser';

// Moooni (https://carlsatina.github.io/moooni/docs/): page views, uncaught
// errors, failed requests and Vue errors. Off unless VITE_MOOONI_ENDPOINT and
// VITE_MOOONI_KEY (a Browser key, mk_pub_…) are set at build time.

const endpoint = import.meta.env.VITE_MOOONI_ENDPOINT?.trim();
const apiKey = import.meta.env.VITE_MOOONI_KEY?.trim();
const enabled = Boolean(endpoint && apiKey);

export const initMonitoring = (app: App) => {
    if (!enabled) {
        return;
    }
    Monitor.init({
        endpoint: endpoint as string,
        apiKey: apiKey as string,
        environment: import.meta.env.MODE,
        release: import.meta.env.VITE_APP_RELEASE || undefined,
    });

    const previous = app.config.errorHandler;
    app.config.errorHandler = (err, instance, info) => {
        Monitor.captureException(err, { tags: { vue_info: info } });
        if (previous) {
            previous(err, instance, info);
        } else {
            console.error(err);
        }
    };
};

// Opaque user id only, never an e-mail address or name.
export const setMonitoringUser = (userId: string | null) => {
    if (enabled) {
        Monitor.setUser(userId);
    }
};
