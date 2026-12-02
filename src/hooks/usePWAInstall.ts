import { useState, useEffect, useCallback } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

declare global {
  interface Window {
    __RJ_DEFERRED_PWA_PROMPT__?: BeforeInstallPromptEvent | null;
  }
  interface Navigator {
    standalone?: boolean;
  }
}

const DISMISS_STORAGE_KEY = 'rj_pwa_install_banner_dismissed';

export type InstallOutcome = 'accepted' | 'dismissed' | 'fallback';

function checkIsInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const isStandaloneDisplay =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches;
    const isIosStandalone = window.navigator.standalone === true;
    const isTwaReferrer = document.referrer.includes('android-app://');
    return isStandaloneDisplay || isIosStandalone || isTwaReferrer;
  } catch {
    return false;
  }
}

function readDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DISMISS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function detectPlatform() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { isIOS: false, isAndroid: false, isInAppOrIframe: false };
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  let isIframe = false;
  try {
    isIframe = window.self !== window.top;
  } catch {
    isIframe = true;
  }
  const isInAppWebView = /FBAN|FBAV|Instagram|Line|WhatsApp|Snapchat|Twitter|WebView|; wv\)/i.test(ua);

  return {
    isIOS,
    isAndroid,
    isInAppOrIframe: isIframe || isInAppWebView,
  };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window !== 'undefined' && window.__RJ_DEFERRED_PWA_PROMPT__) {
      return window.__RJ_DEFERRED_PWA_PROMPT__;
    }
    return null;
  });
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkIsInstalled());
  const [isDismissed, setIsDismissed] = useState<boolean>(() => readDismissed());
  const [isInstalling, setIsInstalling] = useState<boolean>(false);
  const [platform] = useState(() => detectPlatform());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (window.__RJ_DEFERRED_PWA_PROMPT__) {
      setDeferredPrompt(window.__RJ_DEFERRED_PWA_PROMPT__);
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      window.__RJ_DEFERRED_PWA_PROMPT__ = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      window.__RJ_DEFERRED_PWA_PROMPT__ = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
    };

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = () => {
      if (checkIsInstalled()) {
        setIsInstalled(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleDisplayModeChange);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleDisplayModeChange);
      }
    };
  }, []);

  const dismiss = useCallback(() => {
    setIsDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage quota / private mode errors
    }
  }, []);

  const install = useCallback(async (): Promise<InstallOutcome> => {
    const activePrompt = deferredPrompt || window.__RJ_DEFERRED_PWA_PROMPT__ || null;
    if (!activePrompt) {
      return 'fallback';
    }

    setIsInstalling(true);
    try {
      await activePrompt.prompt();
      const { outcome } = await activePrompt.userChoice;
      window.__RJ_DEFERRED_PWA_PROMPT__ = null;
      setDeferredPrompt(null);

      if (outcome === 'accepted') {
        setIsInstalled(true);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      window.__RJ_DEFERRED_PWA_PROMPT__ = null;
      setDeferredPrompt(null);
      return 'fallback';
    } finally {
      setIsInstalling(false);
    }
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isDismissed,
    isInstalling,
    isIOS: platform.isIOS,
    isAndroid: platform.isAndroid,
    isInAppOrIframe: platform.isInAppOrIframe,
    install,
    dismiss,
  };
}
