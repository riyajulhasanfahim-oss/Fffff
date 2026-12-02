import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  Download,
  Share,
  PlusSquare,
  MoreVertical,
  Smartphone,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { usePWAInstall } from '../../hooks/usePWAInstall';

const HIDDEN_ROUTE_PREFIXES = [
  '/admin',
  '/product/',
  '/chat/',
  '/vendor/chat/',
  '/checkout',
];

export default function PWAInstallBanner() {
  const location = useLocation();
  const {
    isInstallable,
    isInstalled,
    isDismissed,
    isInstalling,
    isIOS,
    isAndroid,
    isInAppOrIframe,
    install,
    dismiss,
  } = usePWAInstall();

  const [readyToShow, setReadyToShow] = useState(false);
  const [showFallbackModal, setShowFallbackModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Delay banner entrance slightly so it appears cleanly after the initial splash screen
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setReadyToShow(true);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, []);

  const isHiddenRoute = HIDDEN_ROUTE_PREFIXES.some((prefix) =>
    location.pathname.startsWith(prefix)
  );

  const shouldRenderBanner =
    readyToShow && !isInstalled && !isDismissed && !isHiddenRoute;

  const handleInstallClick = async () => {
    if (isInstalling) return;
    const result = await install();
    if (result === 'accepted') {
      toast.success('Installing RJ WORLD BD app...');
    } else if (result === 'fallback') {
      setShowFallbackModal(true);
    }
  };

  const handleCopyUrl = async () => {
    const urlToCopy =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://rjworldbd.com';
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedUrl(true);
      toast.success('Website link copied! Open it in Chrome or Safari to install.');
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      toast.error('Unable to copy link automatically.');
    }
  };

  return (
    <>
      <AnimatePresence>
        {shouldRenderBanner && !showFallbackModal && (
          <motion.aside
            key="pwa-install-banner"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            role="region"
            aria-label="Install RJ WORLD BD App"
            className="fixed left-3 right-3 sm:left-auto sm:right-5 sm:w-[390px] z-40 bottom-[calc(58px+env(safe-area-inset-bottom))] print:hidden no-print pointer-events-auto"
          >
            <div className="relative overflow-hidden rounded-2xl bg-white/95 backdrop-blur-xl border border-indigo-200/80 shadow-[0_10px_32px_-8px_rgba(79,70,229,0.28),0_4px_12px_-4px_rgba(15,23,42,0.12)] px-3 py-2.5 sm:px-3.5 sm:py-3">
              {/* Subtle top purple-blue accent bar */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600" />

              <div className="flex items-center gap-2.5 sm:gap-3">
                {/* Existing App Logo */}
                <div className="shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br from-indigo-50 via-white to-blue-50 border border-indigo-100/90 shadow-xs flex items-center justify-center p-1">
                  <img
                    src="/rj-world-logo.png"
                    alt="RJ WORLD BD"
                    className="w-full h-full object-contain"
                    draggable={false}
                  />
                </div>

                {/* Title & Subtitle */}
                <div className="min-w-0 flex-1">
                  <h2 className="text-[13px] sm:text-sm font-bold text-slate-900 leading-tight truncate">
                    Install RJ WORLD BD
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-500 leading-snug line-clamp-1 mt-0.5">
                    Install our app for a better experience
                  </p>
                </div>

                {/* Actions: Install button + Close X */}
                <div className="shrink-0 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    disabled={isInstalling}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-700 hover:via-indigo-700 hover:to-blue-700 active:scale-95 text-white text-xs sm:text-[13px] font-semibold px-3 py-2 sm:px-3.5 shadow-[0_4px_14px_-3px_rgba(79,70,229,0.55)] transition-all duration-200 cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{isInstalling ? 'Opening...' : 'Install'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={dismiss}
                    aria-label="Dismiss install banner"
                    className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 active:scale-90 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Platform-Aware Fallback Installation Modal */}
      <AnimatePresence>
        {showFallbackModal && (
          <motion.div
            key="pwa-install-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-3 sm:p-4 print:hidden no-print"
            onClick={() => setShowFallbackModal(false)}
          >
            <motion.div
              key="pwa-install-modal-sheet"
              initial={{ opacity: 0, y: 32, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwa-install-modal-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200/80 mb-[env(safe-area-inset-bottom)]"
            >
              {/* Header */}
              <div className="relative bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 px-5 py-4 text-white">
                <button
                  type="button"
                  onClick={() => setShowFallbackModal(false)}
                  aria-label="Close installation guide"
                  className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-3 pr-8">
                  <div className="w-12 h-12 rounded-xl bg-white p-1.5 shadow-md shrink-0 flex items-center justify-center">
                    <img
                      src="/rj-world-logo.png"
                      alt="RJ WORLD BD"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div>
                    <h3
                      id="pwa-install-modal-title"
                      className="text-base font-bold leading-tight"
                    >
                      Install RJ WORLD BD
                    </h3>
                    <p className="text-xs text-indigo-100 mt-0.5">
                      Add to your home screen for quick, app-like access
                    </p>
                  </div>
                </div>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4">
                {isInAppOrIframe && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200/80 p-3 text-xs text-amber-900 flex items-start gap-2.5">
                    <ExternalLink className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Open in your main browser</p>
                      <p className="text-amber-800/90 mt-0.5 leading-relaxed">
                        In-app browsers restrict direct app installation. Open this site in{' '}
                        <span className="font-semibold">{isIOS ? 'Safari' : 'Google Chrome'}</span>{' '}
                        to install it directly to your home screen.
                      </p>
                    </div>
                  </div>
                )}

                {isIOS ? (
                  <ol className="space-y-3 text-sm text-slate-700">
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <div className="flex-1 leading-relaxed">
                        Tap the{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                          <Share className="w-3.5 h-3.5 text-indigo-600" />
                          Share
                        </span>{' '}
                        button in Safari&apos;s toolbar.
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <div className="flex-1 leading-relaxed">
                        Scroll down and tap{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                          <PlusSquare className="w-3.5 h-3.5 text-indigo-600" />
                          Add to Home Screen
                        </span>
                        .
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <div className="flex-1 leading-relaxed">
                        Tap <span className="font-semibold text-slate-900">Add</span> in the top-right corner to finish installing.
                      </div>
                    </li>
                  </ol>
                ) : isAndroid ? (
                  <ol className="space-y-3 text-sm text-slate-700">
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <div className="flex-1 leading-relaxed">
                        Tap the browser menu{' '}
                        <span className="inline-flex items-center gap-0.5 font-semibold text-slate-900">
                          <MoreVertical className="w-3.5 h-3.5 text-indigo-600" />
                          (three dots)
                        </span>{' '}
                        at the top right of Chrome.
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <div className="flex-1 leading-relaxed">
                        Select{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                          <Smartphone className="w-3.5 h-3.5 text-indigo-600" />
                          Install app
                        </span>{' '}
                        or <span className="font-semibold text-slate-900">Add to Home screen</span>.
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <div className="flex-1 leading-relaxed">
                        Tap <span className="font-semibold text-slate-900">Install</span> to add RJ WORLD BD to your home screen.
                      </div>
                    </li>
                  </ol>
                ) : (
                  <ol className="space-y-3 text-sm text-slate-700">
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <div className="flex-1 leading-relaxed">
                        Click the{' '}
                        <span className="font-semibold text-slate-900">Install</span> icon in your browser&apos;s address bar, or open the browser menu.
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <div className="flex-1 leading-relaxed">
                        Choose <span className="font-semibold text-slate-900">Install RJ WORLD BD</span> to launch it as a standalone app.
                      </div>
                    </li>
                  </ol>
                )}

                {/* Action Footer */}
                <div className="pt-1 flex items-center gap-2.5">
                  {isInstallable ? (
                    <button
                      type="button"
                      onClick={async () => {
                        setShowFallbackModal(false);
                        await handleInstallClick();
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-700 hover:via-indigo-700 hover:to-blue-700 text-white text-sm font-semibold py-2.5 px-4 shadow-md transition-all cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      Install Now
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/80 text-indigo-700 text-sm font-semibold py-2.5 px-4 transition-colors cursor-pointer"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-600" />
                          <span>Link Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>Copy App Link</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowFallbackModal(false)}
                    className="rounded-xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 hover:from-violet-700 hover:via-indigo-700 hover:to-blue-700 text-white text-sm font-semibold py-2.5 px-5 shadow-sm transition-all cursor-pointer"
                  >
                    Got It
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
