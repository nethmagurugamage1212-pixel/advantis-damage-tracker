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
        <div className="splash-logo-pill">
          <img
            src="/advantis-logo.png"
            alt="Advantis"
            className="splash-logo-img"
          />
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
