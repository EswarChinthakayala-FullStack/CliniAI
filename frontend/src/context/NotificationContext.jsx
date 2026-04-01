import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';

const NotificationContext = createContext(null);

export const NotificationProvider = ({ children }) => {
    const { token } = useAuth();
    const [unreadCount, setUnreadCount] = useState(0);

    const refreshCount = useCallback(async () => {
        if (!token) return;
        try {
            const r = await fetch('http://localhost:5000/api/portal/notifications', {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (r.ok) {
                const json = await r.json();
                setUnreadCount(json.filter(n => !n.isRead).length);
            }
        } catch (e) {
            console.error("Failed to fetch notification count", e);
        }
    }, [token]);

    useEffect(() => {
        refreshCount();
        const interval = setInterval(refreshCount, 30000);
        return () => clearInterval(interval);
    }, [refreshCount]);

    return (
        <NotificationContext.Provider value={{ unreadCount, refreshCount }}>
            {children}
        </NotificationContext.Provider>
    );
};

export const useNotifications = () => useContext(NotificationContext);
