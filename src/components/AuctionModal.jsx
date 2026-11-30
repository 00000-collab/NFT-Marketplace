import React, { useEffect, useState, useCallback } from 'react';
import { ethers } from 'ethers';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { X, ExternalLink, Gavel, Clock, ChevronRight } from 'lucide-react';
import { getReadOnlyContract, getReadOnlyProvider, initContract } from '../utils/contract';
import { useWallet } from '../context/WalletContext';
import {
  formatEth, auctionStatus, truncateAddress,
  friendlyError, timeLeft, etherscanLink,
} from '../utils/helpers';
import { resolveNftMetadata } from '../utils/metadata';
import PlaceholderImage from './PlaceholderImage';
import CountdownTimer from './CountdownTimer';
import StatusBadge from './StatusBadge';

const inputSt = {
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.1)',
  color: '#e2e8f0',
};

export default function AuctionModal({ auction, onClose, onRefresh }) {
  const wallet    = useWallet();
  const [bidAmount, setBidAmount]     = useState('');
  const [extraMinutes, setExtraMinutes] = useState('30');
  const [loading, setLoading]         = useState(false);
  const [bids, setBids]               = useState([]);
  const [bidsLoading, setBidsLoading] = useState(true);
  const [meta, setMeta]               = useState(auction.metadata || null);

  const id        = Number(auction.id);
  const status    = auctionStatus(auction);
  const remaining = timeLeft(auction.endTime).total;
  const userAddress = wallet.address || '';
  const isSeller     = userAddress && auction.seller?.toLowerCase() === userAddress.toLowerCase();
  const canEndOrClaim = auction.active && remaining <= 0;
  const canCancel    = status === 'Live' && isSeller && auction.highestBidder === ethers.ZeroAddress;
  const canBid       = status === 'Live' && remaining > 0 && !isSeller;

  const loadDetails = useCallback(async () => {
    setBidsLoading(true);
    try {
      const readProvider = wallet.provider || getReadOnlyProvider();
      const readContract = getReadOnlyContract();
      const resolved = await resolveNftMetadata(readProvider, auction.nft, auction.tokenId);
      if (resolved) setMeta(resolved);
      const filter = readContract.filters.NewBid();
      const logs = await readContract.queryFilter(filter, -20000);
      const history = logs
        .filter((l) => Number(l.args.auctionId) === id)
        .map((l) => ({ bidder: l.args.bidder, amount: ethers.formatEther(l.args.amount), txHash: l.transactionHash, blockNumber: l.blockNumber }))
        .reverse();
      setBids(history);
    } catch { /* ignore */ }
    finally { setBidsLoading(false); }
  }, [auction.nft, auction.tokenId, id, wallet.provider]);

  useEffect(() => { loadDetails(); }, [loadDetails]);

  const requireConnectedSepolia = async () => {
    if (!wallet.isConnected) {
      const ok = await wallet.connect();
      if (!ok) return null;
    }
    if (!wallet.isSepolia) { toast.error('Switch your wallet to Sepolia to continue.'); return null; }
    return initContract({ signer: wallet.signer, provider: wallet.provider });
  };

  const validateBid = () => {
    if (!bidAmount || Number.isNaN(Number(bidAmount)) || Number(bidAmount) <= 0) {
      toast.error('Enter a bid amount in ETH.'); return null;
    }
    let wei;
    try { wei = ethers.parseEther(bidAmount.trim()); }
    catch { toast.error('That doesn’t look like a valid ETH amount.'); return null; }
    if (wei < auction.startPrice) { toast.error(`Bid must be at least ${formatEth(auction.startPrice)} ETH.`); return null; }
    if (auction.highestBid > 0n && wei <= auction.highestBid) { toast.error(`Bid must be higher than ${formatEth(auction.highestBid)} ETH.`); return null; }
    return wei;
  };

  const handleBid = async () => {
    const wei = validateBid();
    if (!wei) return;
    setLoading(true);
    try {
      const ctx = await requireConnectedSepolia();
      if (!ctx) return;
      toast.loading('Confirm your bid in MetaMask…', { id: 'modal-tx' });
      const tx = await ctx.contract.placeBid(id, { value: wei });
      toast.loading('Waiting for confirmation…', { id: 'modal-tx' });
      await tx.wait();
      toast.success('Bid placed!', { id: 'modal-tx' });
      setBidAmount(''); await loadDetails(); onRefresh?.();
    } catch (e) {
      const msg = friendlyError(e);
      toast.error(msg || "Couldn't place your bid. Please check your wallet and try again.", { id: 'modal-tx' });
    }
    finally { setLoading(false); }
  };

  const handleEndOrClaim = async () => {
    setLoading(true);
    try {
      const ctx = await requireConnectedSepolia();
      if (!ctx) return;
      toast.loading('Finalizing auction…', { id: 'modal-tx' });
      const tx = await ctx.contract.endAuction(id);
      await tx.wait();
      toast.success('Auction settled!', { id: 'modal-tx' });
      onRefresh?.(); onClose();
    } catch (e) { toast.error(friendlyError(e), { id: 'modal-tx' }); }
    finally { setLoading(false); }
  };

  const handleExtend = async () => {
    const mins = parseInt(extraMinutes, 10);
    if (!mins || mins <= 0) { toast.error('Enter valid minutes to extend.'); return; }
    setLoading(true);
    try {
      const ctx = await requireConnectedSepolia();
      if (!ctx) return;
      toast.loading('Extending auction…', { id: 'modal-tx' });
      const tx = await ctx.contract.extendAuction(id, BigInt(mins * 60));
      await tx.wait();
      toast.success(`Extended by ${mins} min!`, { id: 'modal-tx' });
      onRefresh?.(); onClose();
    } catch (e) { toast.error(friendlyError(e), { id: 'modal-tx' }); }
    finally { setLoading(false); }
  };

  const handleCancel = async () => {
    setLoading(true);
    try {
      const ctx = await requireConnectedSepolia();
      if (!ctx) return;
      toast.loading('Cancelling auction…', { id: 'modal-tx' });
      const tx = await ctx.contract.cancelAuction(id);
      await tx.wait();
      toast.success('Auction cancelled!', { id: 'modal-tx' });
      onRefresh?.(); onClose();
    } catch (e) { toast.error(friendlyError(e), { id: 'modal-tx' }); }
    finally { setLoading(false); }
  };

  const title = meta?.name || `Auction #${id}`;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.93, opacity: 0, y: 16 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.93, opacity: 0, y: 16 }}
        onClick={(e) => e.stopPropagation()}
        className="max-w-2xl w-full max-h-[92vh] overflow-auto rounded-2xl"
        style={{
          background: 'rgba(8,8,16,0.97)',
          border: '1px solid rgba(139,92,246,0.25)',
          backdropFilter: 'blur(20px)',
          boxShadow: '0 40px 100px rgba(0,0,0,0.7)',
        }}
      >
        {/* Close button */}
        <div className="flex items-center justify-between px-6 pt-5 pb-0">
          <div>
            <h2 className="text-lg font-bold text-white">{title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">Auction #{id} · Token #{Number(auction.tokenId)}</p>
          </div>
          <button onClick={onClose}
            aria-label="Close auction details"
            className="p-2 rounded-xl text-slate-500 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-0">
          {/* Image */}
          <div className="p-5 md:p-6 md:pr-3">
            <div className="rounded-2xl overflow-hidden">
              <PlaceholderImage id={id} src={meta?.image || ''} alt={title} className="w-full aspect-square text-5xl" />
            </div>
            {/* Bid History */}
            <div className="mt-4">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Bid History</h3>
              {bidsLoading ? (
                <div className="h-10 rounded-xl animate-pulse" style={{ background: 'rgba(255,255,255,0.05)' }} />
              ) : bids.length === 0 ? (
                <p className="text-xs text-slate-600">No bids placed yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {bids.map((b, idx) => (
                    <div key={`${b.txHash}-${idx}`}
                      className="flex items-center justify-between text-xs px-3 py-2 rounded-xl"
                      style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.05)' }}
                    >
                      <span className="font-mono text-slate-400">{truncateAddress(b.bidder)}</span>
                      <span className="text-cyan-400 font-bold tabular-nums">{b.amount} ETH</span>
                      <a href={etherscanLink('tx', b.txHash)} target="_blank" rel="noreferrer"
                        className="text-purple-400 hover:text-purple-300 transition-colors">
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Details & Actions */}
          <div className="p-5 pt-0 md:p-6 md:pl-3 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              {/* Status + full description */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <StatusBadge status={status} />
                  <span className="text-xs font-mono text-slate-500">Token #{Number(auction.tokenId)}</span>
                </div>
                {meta?.description && (
                  <p className="text-xs text-slate-300 leading-relaxed">{meta.description}</p>
                )}
              </div>

              {/* Attributes */}
              {Array.isArray(meta?.attributes) && meta.attributes.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Attributes</p>
                  <div className="grid grid-cols-2 gap-2">
                    {meta.attributes.map((attr, idx) => (
                      <div
                        key={`${attr.trait_type}-${idx}`}
                        className="px-3 py-2 rounded-xl"
                        style={{ background: 'rgba(124,58,237,0.08)', border: '1px solid rgba(139,92,246,0.2)' }}
                      >
                        <span className="block text-[10px] uppercase tracking-wider text-purple-300/80 truncate">
                          {attr.trait_type}
                        </span>
                        <span className="block text-xs font-semibold text-white truncate mt-0.5">
                          {String(attr.value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Info grid */}
              <div className="p-4 rounded-2xl space-y-3" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                {[
                  { label: 'Seller / Owner', value: truncateAddress(auction.seller), mono: true, link: etherscanLink('address', auction.seller) },
                  { label: 'Token ID',     value: `#${Number(auction.tokenId)}`,   mono: true },
                  { label: 'NFT Contract', value: truncateAddress(auction.nft),    mono: true, link: etherscanLink('address', auction.nft) },
                  { label: 'Reserve',      value: `${formatEth(auction.startPrice)} ETH`, color: '#a855f7' },
                  { label: 'Highest Bid',  value: auction.highestBid > 0n ? `${formatEth(auction.highestBid)} ETH` : 'No bids', color: '#06b6d4' },
                ].map(({ label, value, mono, link, color }) => (
                  <div key={label} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">{label}</span>
                    {link ? (
                      <a href={link} target="_blank" rel="noreferrer"
                        className="font-mono text-purple-400 hover:text-purple-300 transition-colors">{value}</a>
                    ) : (
                      <span className={`font-${mono ? 'mono' : 'semibold'} text-right`} style={{ color: color || '#e2e8f0' }}>{value}</span>
                    )}
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 border-t text-xs" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
                  <span className="text-slate-500 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />Time Remaining</span>
                  {status === 'Live'
                    ? <CountdownTimer endTime={auction.endTime} className="text-emerald-400 font-bold tabular-nums" />
                    : <span className="text-red-400 font-semibold">{status}</span>
                  }
                </div>

                {/* Add to MetaMask button */}
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.ethereum) {
                      toast.error('MetaMask extension not found.');
                      return;
                    }
                    try {
                      const wasAdded = await window.ethereum.request({
                        method: 'wallet_watchAsset',
                        params: {
                          type: 'ERC721',
                          options: {
                            address: auction.nft,
                            tokenId: String(auction.tokenId),
                          },
                        },
                      });
                      if (wasAdded) toast.success('NFT added to MetaMask!');
                    } catch (err) {
                      toast.error(friendlyError(err) || 'Import token #' + Number(auction.tokenId) + ' in MetaMask manually.');
                    }
                  }}
                  className="w-full mt-2 py-1.5 rounded-xl text-[11px] font-semibold text-amber-300 hover:text-amber-200 cursor-pointer transition-all flex items-center justify-center gap-1.5"
                  style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)' }}
                >
                  <span>🦊 Add to MetaMask</span>
                </button>
              </div>

              {/* Bid input */}
              {canBid && (
                wallet.isConnected ? (
                  <div className="space-y-2">
                    <label className="text-xs text-slate-400">
                      Place Bid (min{' '}
                      {auction.highestBid > 0n ? `> ${formatEth(auction.highestBid)}` : formatEth(auction.startPrice)}{' '}ETH)
                    </label>
                    <div className="flex gap-2">
                      <input type="number" step="0.001" min="0" placeholder="0.05"
                        value={bidAmount} onChange={(e) => setBidAmount(e.target.value)}
                        className="flex-1 px-3.5 py-2.5 rounded-xl text-sm focus:outline-none focus:border-purple-500 transition-colors placeholder-slate-500"
                        style={inputSt}
                      />
                      <button onClick={handleBid} disabled={loading}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-50 transition-all"
                        style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
                      >
                        <Gavel className="w-4 h-4" />
                        <span>{loading ? '…' : 'Bid'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => wallet.connect()}
                    className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer transition-all"
                    style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
                  >
                    Connect Wallet to Bid
                  </button>
                )
              )}

              {/* Extend (seller) */}
              {status === 'Live' && isSeller && (
                <div className="flex items-center gap-2">
                  <input type="number" min="1" value={extraMinutes} onChange={(e) => setExtraMinutes(e.target.value)}
                    className="w-20 px-3 py-2 rounded-xl text-sm focus:outline-none focus:border-purple-500 transition-colors text-center"
                    style={inputSt}
                  />
                  <span className="text-xs text-slate-500">min</span>
                  <button onClick={handleExtend} disabled={loading}
                    className="flex-1 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50 transition-all"
                    style={{ background: 'rgba(124,58,237,0.3)', border: '1px solid rgba(124,58,237,0.5)' }}
                  >
                    Extend Auction
                  </button>
                </div>
              )}
            </div>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center gap-2 pt-4 border-t" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
              {canEndOrClaim && wallet.isConnected && (
                <button onClick={handleEndOrClaim} disabled={loading}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-50 transition-all"
                  style={{ background: 'linear-gradient(135deg, #059669, #0891b2)' }}
                >
                  {auction.highestBidder !== ethers.ZeroAddress ? 'End & Settle' : 'End Auction'}
                </button>
              )}
              {canCancel && (
                <button onClick={handleCancel} disabled={loading}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-50 transition-all"
                  style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.4)', color: '#fca5a5' }}
                >
                  Cancel Auction
                </button>
              )}
              <button onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-sm cursor-pointer transition-colors text-slate-400 hover:text-white"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
