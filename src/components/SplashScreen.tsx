import { useEffect, useState } from 'react';

interface SplashScreenProps {
  onDone?: () => void;
}

export function SplashScreen({ onDone }: SplashScreenProps) {
  const [phase, setPhase] = useState<'visible' | 'sliding' | 'hidden'>('visible');

  useEffect(() => {
    const slideTimer = window.setTimeout(() => {
      setPhase('sliding');
    }, 1000);

    const hideTimer = window.setTimeout(() => {
      setPhase('hidden');
      onDone?.();
    }, 1450);

    return () => {
      window.clearTimeout(slideTimer);
      window.clearTimeout(hideTimer);
    };
  }, [onDone]);

  if (phase === 'hidden') return null;

  return (
    <div
      className={`splash-overlay no-print ${phase === 'sliding' ? 'sliding-up' : ''}`}
      onClick={() => {
        setPhase('sliding');
        window.setTimeout(() => {
          setPhase('hidden');
          onDone?.();
        }, 320);
      }}
      role="status"
      aria-label="Advantis Siyambalape Hub Loading"
    >
      <div className="splash-card">
        <div className="splash-emblem-wrap">
          <svg
            width="74"
            height="74"
            viewBox="0 0 512 512"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id="splashBg"
                x1="48"
                y1="32"
                x2="464"
                y2="480"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#0b1830" />
                <stop offset="55%" stopColor="#0f2548" />
                <stop offset="100%" stopColor="#071122" />
              </linearGradient>
              <linearGradient
                id="splashAccent"
                x1="140"
                y1="100"
                x2="372"
                y2="412"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#7dd3fc" />
                <stop offset="50%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#2563eb" />
              </linearGradient>
              <linearGradient
                id="splashBar"
                x1="180"
                y1="290"
                x2="332"
                y2="336"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#34d399" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
            </defs>
            <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#splashBg)" />
            <rect
              x="20"
              y="20"
              width="472"
              height="472"
              rx="108"
              stroke="rgba(148,163,184,0.34)"
              strokeWidth="4"
            />
            <path
              d="M256 96L406 392H344L256 212L168 392H106L256 96Z"
              fill="url(#splashAccent)"
            />
            <path d="M188 296H324L304 340H208L188 296Z" fill="url(#splashBar)" />
            <path d="M256 154L282 198H230L256 154Z" fill="#f8fafc" fillOpacity="0.94" />
          </svg>
        </div>
        <h2 className="splash-title">Advantis Siyambalape Hub</h2>
        <p className="splash-subtitle">Warehouse Quality &amp; Damage Control</p>
        <div className="splash-progress">
          <div className="splash-progress-fill" />
        </div>
      </div>
    </div>
  );
}
