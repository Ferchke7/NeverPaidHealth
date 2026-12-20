import React, { useState, useEffect, useRef } from 'react';
import { apiClient } from '../../../shared/api/client.ts';
import { useAuthStore } from '../../../entities/user/model/authStore.ts';
import { AuthResponse } from '../../../entities/user/model/types.ts';
import { ENV } from '../../../shared/config/env.ts';
import { useTranslation } from '../../../shared/lib/i18n/i18n.ts';
import { useThemeStore } from '../../../shared/lib/theme/themeStore.ts';
import { Button } from '../../../shared/ui/button.tsx';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          prompt: (momentListener?: (notification: unknown) => void) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              width?: number | string;
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              logo_alignment?: 'left' | 'center';
            }
          ) => void;
        };
      };
    };
  }
}

export const GoogleSignInButton: React.FC = () => {
  const setAuth = useAuthStore((s) => s.setAuth);
  const { t } = useTranslation();
  const theme = useThemeStore((s) => s.theme);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ENV.GOOGLE_CLIENT_ID) return;

    const renderGsiButton = () => {
      if (!window.google || !ENV.GOOGLE_CLIENT_ID || !googleBtnRef.current) return;
      try {
        window.google.accounts.id.initialize({
          client_id: ENV.GOOGLE_CLIENT_ID,
          callback: async (response: { credential: string }) => {
            setLoading(true);
            setError(null);
            try {
              const res = await apiClient<AuthResponse>('/auth/google', {
                method: 'POST',
                body: JSON.stringify({ id_token: response.credential }),
              });
              setAuth(res.access_token, res.user, 'google');
            } catch (err: unknown) {
              setError(err instanceof Error ? err.message : t('auth.googleFailed'));
            } finally {
              setLoading(false);
            }
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        // Google GSI requires an integer pixel width (not percentage strings!)
        const containerWidth = Math.floor(googleBtnRef.current.getBoundingClientRect().width || 280);
        const safeWidth = Math.min(400, Math.max(220, containerWidth));

        googleBtnRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: theme === 'dark' ? 'filled_black' : 'outline',
          size: 'large',
          width: safeWidth,
          text: 'continue_with',
          shape: 'rectangular',
        });
      } catch (e) {
        console.warn('Google GSI init failed:', e);
      }
    };

    const existingScript = document.getElementById('google-gsi-client');
    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'google-gsi-client';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = renderGsiButton;
      document.body.appendChild(script);
    } else if (window.google) {
      renderGsiButton();
    }

    const onResize = () => renderGsiButton();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [setAuth, theme, t]);

  const handleManualClick = () => {
    if (!ENV.GOOGLE_CLIENT_ID) {
      setError(t('auth.googleClientMissing'));
      return;
    }

    if (window.google) {
      window.google.accounts.id.prompt();
    } else {
      setError(t('auth.googleSdkLoading'));
    }
  };

  const buttonText = loading ? t('auth.signingIn') : t('auth.continueWithGoogleBtn');

  return (
    <div className="space-y-3 w-full">
      {ENV.GOOGLE_CLIENT_ID ? (
        <div ref={googleBtnRef} className="w-full flex justify-center min-h-[48px] overflow-hidden">
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={handleManualClick}
            isLoading={loading}
          >
            <GoogleIcon />
            <span>{buttonText}</span>
          </Button>
        </div>
      ) : (
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          onClick={handleManualClick}
          isLoading={loading}
        >
          <GoogleIcon />
          <span>{buttonText}</span>
        </Button>
      )}

      {error && (
        <div className="bg-[var(--status-err-bg)] rounded-[12px] px-3.5 py-2.5 text-[13px] text-[var(--status-err)] font-medium">
          {error}
        </div>
      )}
    </div>
  );
};

const GoogleIcon: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="currentColor"
      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
    />
  </svg>
);
