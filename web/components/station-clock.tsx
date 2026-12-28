'use client';

import { useEffect, useState } from 'react';

type Reading = { digits: string; day: string };

function read(now: Date): Reading {
  const two = (value: number) => String(value).padStart(2, '0');
  return {
    digits: two(now.getHours()) + two(now.getMinutes()),
    day: now.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }),
  };
}

/** Shows this device's own time. The server cannot know it, so the flaps stay blank until the page is running. */
export function StationClock() {
  const [reading, setReading] = useState<Reading>({ digits: '    ', day: '' });

  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const now = new Date();
      setReading(read(now));
      timer = window.setTimeout(tick, 60_050 - now.getSeconds() * 1000 - now.getMilliseconds());
    };
    tick();
    return () => window.clearTimeout(timer);
  }, []);

  const flap = (place: number) => (
    <b className="flap">
      <i key={reading.digits[place]}>{reading.digits[place]}</i>
    </b>
  );

  return (
    <div className="kit clock">
      <p>Local time</p>
      <div className="flaps">
        {flap(0)}
        {flap(1)}
        <u />
        {flap(2)}
        {flap(3)}
      </div>
      <p className="day">{reading.day}</p>
    </div>
  );
}
