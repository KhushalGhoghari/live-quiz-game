import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

export default function Timer({
  endsAt,
  durationMs = 10000,
  isActive,
  clockOffsetMs = 0,
}) {
  const [remainingMs, setRemainingMs] = useState(() =>
    endsAt && isActive ? Math.max(0, endsAt - (Date.now() + clockOffsetMs)) : 0
  );

  useEffect(() => {
    if (!endsAt || !isActive) {
      setRemainingMs(0);
      return;
    }

    const update = () => {
      const left = Math.max(0, endsAt - (Date.now() + clockOffsetMs));
      setRemainingMs(left);
    };

    update();
    const interval = setInterval(update, 50);
    return () => clearInterval(interval);
  }, [endsAt, isActive, clockOffsetMs]);

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const exactSeconds = (remainingMs / 1000).toFixed(1);
  const progressPct =
    durationMs > 0 ? Math.min(100, Math.max(0, (remainingMs / durationMs) * 100)) : 0;

  const urgencyClass =
    !isActive || remainingMs === 0
      ? 'timer-expired'
      : secondsLeft <= 3
        ? 'timer-urgent'
        : 'timer-normal';

  return (
    <div className={`timer-box ${urgencyClass}`}>
      <div className="timer-header">
        <span className="timer-label">
          <Clock size={16} />
          {isActive && remainingMs > 0 ? 'Time Remaining' : 'Time Up'}
        </span>
        <span className="timer-value" data-testid="timer-seconds">
          {isActive ? `${exactSeconds}s` : '0.0s'}
        </span>
      </div>
      <div className="timer-track">
        <div className="timer-fill" style={{ width: `${progressPct}%` }} />
      </div>
    </div>
  );
}
