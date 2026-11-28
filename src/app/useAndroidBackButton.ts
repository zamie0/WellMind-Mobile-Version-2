import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';

/**
 * Android hardware back button: navigate back through routes, and minimise the app on the
 * home screen instead of closing it abruptly.
 */
export const useAndroidBackButton = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapacitorApp.addListener('backButton', () => {
      if (location.pathname === '/') {
        void CapacitorApp.minimizeApp();
      } else {
        navigate(-1);
      }
    });
    return () => {
      void handle.then((h) => h.remove());
    };
  }, [location.pathname, navigate]);
};
