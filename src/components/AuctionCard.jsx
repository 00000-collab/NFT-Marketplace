import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Gavel, Layers } from 'lucide-react';
import PlaceholderImage from './PlaceholderImage';
import CountdownTimer from './CountdownTimer';
import StatusBadge from './StatusBadge';
import { formatEth, auctionStatus, truncateAddress } from '../utils/helpers';
import { getCachedMetadata, resolveNftMetadata } from '../utils/metadata';
import { getReadOnlyProvider } from '../utils/contract';

export default function AuctionCard({ auction, index = 0, onClick }) {
  const status = auctionStatus(auction);
  const id     = Number(auction.id);
  const isLive = status === 'Live';

  const [meta, setMeta] = useState(
    () => auction.metadata || getCachedMetadata(auction.nft, auction.tokenId)
  );

  useEffect(() => {
    let cancelled = false;
    const initial = auction.metadata || getCachedMetadata(auction.nft, auction.tokenId);
    setMeta(initial);
    if (!initial && auction.nft) {
      resolveNftMetadata(getReadOnlyProvider(), auction.nft, auction.tokenId)
        .then((resolved) => {
          if (!cancelled && resolved) setMeta(resolved);
        })
        .catch(() => {});
    }
    return () => { cancelled = true; };
  }, [auction]);

  const title    = meta?.name  || `Auction #${id}`;
  const imageSrc = meta?.image || '';

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.3), duration: 0.25 }}
      whileHover={{ y: -5 }}
      onClick={() => onClick?.(auction)}
      className="group rounded-2xl overflow-hidden cursor-pointer flex flex-col transition-all duration-300"
      style={{
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(255,255,255,0.07)',
        backdropFilter: 'blur(10px)',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'rgba(139,92,246,0.4)';
        e.currentTarget.style.boxShadow   = '0 8px 40px rgba(139,92,246,0.15), 0 0 0 1px rgba(139,92,246,0.15)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'rgba(255,255,255,0.07)';
        e.currentTarget.style.boxShadow   = 'none';
      }}
    >
      {/* Image */}
      <div className="relative overflow-hidden bg-[#0d0d1a]">
        <PlaceholderImage
          id={id}
          src={imageSrc}
          alt={title}
          className="aspect-square w-full text-3xl group-hover:scale-[1.05] transition-transform duration-500"
        />
        {/* Top-left LIVE badge */}
        <div className="absolute top-3 left-3">
          {isLive && (
            <span
              className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full"
              style={{ background: 'rgba(5,5,10,0.85)', border: '1px solid rgba(52,211,153,0.4)', color: '#34d399' }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live
            </span>
          )}
        </div>
        {/* Top-right status */}
        <div className="absolute top-3 right-3">
          <StatusBadge status={status} />
        </div>
        {/* Time left overlay */}
        {isLive && (
          <div
            className="absolute bottom-3 right-3 flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] text-slate-200 font-mono"
            style={{ background: 'rgba(5,5,10,0.80)', border: '1px solid rgba(255,255,255,0.08)' }}
          >
            <Clock className="w-3 h-3 text-slate-400" />
            <CountdownTimer endTime={auction.endTime} className="" />
          </div>
        )}
      </div>

      {/* Body */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div>
          <h3 className="font-semibold text-sm text-white truncate leading-snug">{title}</h3>
          <p className="text-xs text-slate-500 mt-0.5 font-mono truncate">
            #{Number(auction.tokenId)} · {truncateAddress(auction.seller)}
          </p>
        </div>

        <div className="flex items-center justify-between pt-3 border-t" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
          <div>
            <span className="text-[11px] text-slate-500 block mb-0.5">
              {auction.highestBid > 0n ? 'Current Bid' : 'Reserve'}
            </span>
            <p className="text-white font-bold text-sm tabular-nums">
              {auction.highestBid > 0n ? formatEth(auction.highestBid) : formatEth(auction.startPrice)}
              <span className="text-slate-400 font-normal text-xs ml-1">ETH</span>
            </p>
          </div>
          {!isLive && (
            <span className="text-xs text-slate-400 font-medium">{status}</span>
          )}
        </div>

        {/* CTA */}
        <button
          onClick={(e) => { e.stopPropagation(); onClick?.(auction); }}
          className="w-full py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5"
          style={
            isLive
              ? { background: 'linear-gradient(135deg, #7c3aed, #0891b2)', color: 'white' }
              : { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', color: '#94a3b8' }
          }
        >
          {isLive ? (
            <>
              <Gavel className="w-3.5 h-3.5" />
              <span>Place Bid</span>
            </>
          ) : (
            <>
              <Layers className="w-3.5 h-3.5" />
              <span>View Details</span>
            </>
          )}
        </button>
      </div>
    </motion.div>
  );
}
