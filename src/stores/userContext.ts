import { defineStore } from 'pinia';
import { getMe } from '@/api/auth';
import { setMonitoringUser } from '@/monitoring';

export type UserProfile = {
    id: string;
    email: string;
    fullName?: string | null;
    emailVerified?: boolean;
    isSuperAdmin: boolean;
};

export const useUserContextStore = defineStore('userContext', {
    state: () => ({
        profile: null as UserProfile | null,
        features: [] as string[],
        isLoading: false,
        hasLoaded: false,
    }),
    actions: {
        async fetchMe(force = false) {
            if (this.isLoading) return;
            if (this.hasLoaded && !force) return;
            const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
            if (!token) {
                this.$reset();
                return;
            }

            this.isLoading = true;
            try {
                const data = await getMe();
                this.profile = {
                    id: data.user.id,
                    email: data.user.email,
                    fullName: data.user.fullName,
                    emailVerified: Boolean(data.user.emailVerified),
                    isSuperAdmin: Boolean(data.user.isSuperAdmin),
                };
                this.features = (data.user.features as string[]) ?? [];
                this.hasLoaded = true;
                setMonitoringUser(data.user.id);
            } catch (error) {
                this.profile = null;
                this.features = [];
                this.hasLoaded = false;
            } finally {
                this.isLoading = false;
            }
        },
        setFullName(fullName: string) {
            if (this.profile) {
                this.profile.fullName = fullName;
            }
        },
        clear() {
            this.$reset();
            setMonitoringUser(null);
        },
    },
});
