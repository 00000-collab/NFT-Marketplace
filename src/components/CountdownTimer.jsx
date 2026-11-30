import React, { useState, useEffect } from 'react';
import { timeLeft } from '../utils/helpers';

export default function CountdownTimer({ endTime, className = '' }) {
  const [tl, setTl] = useState(() => timeLeft(endTime));

  useEffect(() => {
    const id = setInterval(() => setTl(timeLeft(endTime)), 1000);
    return () => clearInterval(id);
  }, [endTime]);

  if (tl.total <= 0) {
    return <span className={`text-red-400 font-mono text-sm ${className}`}>Ended</span>;
  }

  const pad = (n) => String(n).padStart(2, '0');

  return (
    <span className={`font-mono text-sm ${className}`}>
      {pad(tl.h)}:{pad(tl.m)}:{pad(tl.s)}
    </span>
  );
}
