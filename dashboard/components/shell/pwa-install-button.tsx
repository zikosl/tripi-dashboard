'use client';

import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

declare global {
  interface Window {
    __tripiInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function PwaInstallButton({ ar }: { ar: boolean }) {
  const [promptEvent, setPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (isStandaloneMode()) {
      setInstalled(true);
      return;
    }

    // Grab the event if it already fired before this component mounted (e.g., on /login or during /auth/me).
    if (window.__tripiInstallPrompt) {
      setPromptEvent(window.__tripiInstallPrompt);
    }

    const onReady = () => {
      if (window.__tripiInstallPrompt) {
        setPromptEvent(window.__tripiInstallPrompt);
      }
    };
    const onNativePrompt = (event: Event) => {
      event.preventDefault();
      window.__tripiInstallPrompt = event as BeforeInstallPromptEvent;
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      window.__tripiInstallPrompt = null;
      setPromptEvent(null);
      setInstalled(true);
    };

    window.addEventListener('tripi:install-ready', onReady);
    window.addEventListener('beforeinstallprompt', onNativePrompt);
    window.addEventListener('tripi:installed', onInstalled);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.removeEventListener('tripi:install-ready', onReady);
      window.removeEventListener('beforeinstallprompt', onNativePrompt);
      window.removeEventListener('tripi:installed', onInstalled);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed || !promptEvent) return null;

  async function install() {
    const current = window.__tripiInstallPrompt ?? promptEvent;
    if (!current) return;
    await current.prompt();
    const { outcome } = await current.userChoice;
    if (outcome === 'accepted') {
      window.__tripiInstallPrompt = null;
      setPromptEvent(null);
      setInstalled(true);
    }
  }

  return (
    <button
      type="button"
      className="topbar-chip"
      onClick={() => void install()}
      aria-label={ar ? 'تثبيت التطبيق' : 'Install app'}
      title={ar ? 'تثبيت التطبيق' : 'Install app'}
    >
      <Download size={15} aria-hidden="true" />
      <span className="hide-xs">{ar ? 'تثبيت' : 'Install'}</span>
    </button>
  );
}
