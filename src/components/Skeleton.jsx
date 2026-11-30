import React from 'react';

export default function Skeleton({ className = '', count = 1 }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={`animate-pulse rounded ${className}`}
          style={{ background: 'rgba(255,255,255,0.06)' }}
        />
      ))}
    </>
  );
}

export function CardSkeleton() {
  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(255,255,255,0.07)',
      }}
    >
      <div
        className="aspect-square animate-pulse"
        style={{ background: 'rgba(255,255,255,0.05)' }}
      />
      <div className="p-4 space-y-3">
        <div
          className="h-4 w-3/4 rounded animate-pulse"
          style={{ background: 'rgba(255,255,255,0.07)' }}
        />
        <div
          className="h-3 w-1/2 rounded animate-pulse"
          style={{ background: 'rgba(255,255,255,0.05)' }}
        />
        <div className="flex justify-between">
          <div
            className="h-3 w-1/3 rounded animate-pulse"
            style={{ background: 'rgba(255,255,255,0.05)' }}
          />
          <div
            className="h-3 w-1/4 rounded animate-pulse"
            style={{ background: 'rgba(255,255,255,0.05)' }}
          />
        </div>
      </div>
    </div>
  );
}
