import {Clock} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';

export function Countdown({
  deadline,
  compact = false,
  onExpire,
}: {
  deadline: number;
  compact?: boolean;
  onExpire?: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const onExpireRef = useRef(onExpire);
  const firedRef = useRef(false);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    const initial = Date.now();
    setNow(initial);
    firedRef.current = initial >= deadline;
    if (initial >= deadline) return;

    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= deadline) {
        window.clearInterval(id);
        if (!firedRef.current) {
          firedRef.current = true;
          onExpireRef.current?.();
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [deadline]);

  const remain = Math.max(0, deadline - now);
  const totalSec = Math.ceil(remain / 1000);
  const min = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const sec = String(totalSec % 60).padStart(2, '0');
  const urgent = remain > 0 && remain <= 90_000;
  const expired = remain === 0;

  return (
    <span
      className={`inline-flex items-center gap-1 tabular text-xs font-medium rounded-full px-2.5 py-0.5 border ${
        expired
          ? 'bg-crimson-soft text-crimson border-crimson-border'
          : urgent
            ? 'bg-crimson-soft text-crimson border-crimson-border animate-pulse'
            : 'bg-amberwarm-soft text-amberwarm border-amberwarm-border'
      }`}
    >
      <Clock className="w-3 h-3 shrink-0" />
      {expired ? '已过接单时限' : compact ? `${min}:${sec}` : `接单剩余 ${min}:${sec}`}
    </span>
  );
}
