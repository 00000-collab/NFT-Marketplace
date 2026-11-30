import React, { useEffect, useMemo, useState } from 'react';
import { generateGradient } from '../utils/helpers';
import { ipfsToGatewayUrls } from '../utils/metadata';

export default function PlaceholderImage({ id, src, alt = '', className = '', children }) {
  const candidates = useMemo(() => ipfsToGatewayUrls(src), [src]);
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setCandidateIdx(0);
    setLoaded(false);
    setFailed(false);
  }, [src]);

  const seed = typeof id === 'number' ? id : parseInt(id, 10) || 0;
  const activeSrc = candidates[candidateIdx] || '';
  const showImage = Boolean(activeSrc) && !failed;

  const handleError = () => {
    if (candidateIdx + 1 < candidates.length) {
      setCandidateIdx((prev) => prev + 1);
      setLoaded(false);
    } else {
      setFailed(true);
    }
  };

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center ${className}`}
      style={{ background: generateGradient(seed) }}
    >
      {/* Subtle geometric identicon overlay when no image */}
      {!showImage && (
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full opacity-20 pointer-events-none"
          aria-hidden="true"
        >
          <circle cx={(seed * 29) % 80 + 10} cy={(seed * 47) % 80 + 10} r="28" fill="white" />
          <rect
            x={(seed * 17) % 60 + 10}
            y={(seed * 53) % 60 + 10}
            width="34"
            height="34"
            rx="8"
            transform={`rotate(${(seed * 35) % 90} 50 50)`}
            fill="white"
          />
        </svg>
      )}

      {showImage && !loaded && (
        <div
          className="absolute inset-0 animate-pulse"
          style={{ background: 'rgba(13, 13, 26, 0.85)' }}
        />
      )}

      {showImage ? (
        <img
          src={activeSrc}
          alt={alt || `NFT #${id}`}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={handleError}
          className={`w-full h-full object-cover transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        children || (
          <span className="relative z-10 text-white/85 font-bold tracking-wide select-none drop-shadow">
            #{id}
          </span>
        )
      )}
    </div>
  );
}
