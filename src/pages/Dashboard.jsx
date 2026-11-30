import React, { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import {
  Layers, Activity, TrendingUp, Percent, RefreshCw,
  ArrowRight, Plus, ExternalLink, Gavel, Sparkles,
} from 'lucide-react';
import { getReadOnlyContract, getContractAddress, SEPOLIA_CHAIN_ID } from '../utils/contract';
import { useWallet } from '../context/WalletContext';
import { auctionStatus, friendlyError, etherscanLink, truncateAddress } from '../utils/helpers';
import AuctionCard from '../components/AuctionCard';
import AuctionModal from '../components/AuctionModal';
import { CardSkeleton } from '../components/Skeleton';
import AnimatedNumber from '../components/AnimatedNumber';

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="px-3 py-2 rounded-xl text-xs shadow-xl"
      style={{ background: 'rgba(10,10,20,0.95)', border: '1px solid rgba(139,92,246,0.3)' }}
    >
      <p className="text-slate-400 mb-0.5 font-mono">{label}</p>
      <p className="text-purple-300 font-bold tabular-nums">
        {Number(payload[0].value || 0).toFixed(4)} ETH
      </p>
    </div>
  );
}

export default function Dashboard() {
  const wallet = useWallet();
  const [loading, setLoading]   = useState(true);
  const [auctions, setAuctions] = useState([]);
  const [stats, setStats]       = useState({ total: 0, volume: 0, commission: 0, live: 0, feePct: null });
  const [error, setError]       = useState(null);
  const [selected, setSelected] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const contract = getReadOnlyContract();
      const [countRaw, feeRaw] = await Promise.all([contract.auctionCount(), contract.FEE()]);
      const count  = Number(countRaw);
      const feePct = Number(feeRaw);
      const all = [];
      let volume = 0, comm = 0, live = 0;
      for (let i = 1; i <= count; i++) {
        const a = await contract.getAuction(i);
        const obj = { id: i, seller: a.seller, nft: a.nft, tokenId: a.tokenId,
          startPrice: a.startPrice, highestBid: a.highestBid,
          highestBidder: a.highestBidder, endTime: a.endTime, active: a.active };
        all.push(obj);
        const bid = Number(ethers.formatEther(a.highestBid));
        volume += bid;
        if (!a.active && a.highestBidder !== ethers.ZeroAddress) comm += (bid * feePct) / 100;
        if (auctionStatus(obj) === 'Live') live++;
      }
      setAuctions(all.reverse());
      setStats({ total: count, volume, commission: comm, live, feePct });
    } catch (e) {
      setError(
        e?.code === 'CONTRACT_NOT_DEPLOYED'
          ? "The auction contract isn't deployed on Sepolia yet."
          : friendlyError(e) || "Couldn't load auctions right now. Please try again."
      );
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { fetchData(); }, [wallet.address, wallet.chainId, fetchData]);

  const chartData = [...auctions].reverse().slice(-10).map((a) => ({
    name: `#${a.id}`,
    eth: parseFloat(ethers.formatEther(a.highestBid > 0n ? a.highestBid : a.startPrice)),
  }));
  const flatChartData = Array.from({ length: 6 }, () => ({ name: '—', eth: 0 }));
  const contractAddress = getContractAddress();

  const statCards = [
    { label: 'Total Auctions',   value: stats.total,      decimals: 0,  icon: Layers,     color: '#7c3aed' },
    { label: 'Live Auctions',    value: stats.live,       decimals: 0,  icon: Activity,   color: '#06b6d4' },
    { label: 'Total Volume',     value: stats.volume,     decimals: 4,  icon: TrendingUp, color: '#a855f7', suffix: ' ETH' },
    {
      label: stats.feePct !== null ? `Protocol Fee (${stats.feePct}%)` : 'Protocol Fee',
      value: stats.commission,
      decimals: 4,
      icon: Percent,
      color: '#0891b2',
      suffix: ' ETH',
    },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="space-y-8">

      {/* ── Hero ── */}
      <section
        className="relative rounded-2xl overflow-hidden p-7 md:p-10"
        style={{
          background: 'linear-gradient(135deg, rgba(124,58,237,0.15) 0%, rgba(8,145,178,0.08) 100%)',
          border: '1px solid rgba(139,92,246,0.2)',
        }}
      >
        {/* ambient glows */}
        <div className="absolute -top-20 -right-20 w-80 h-80 rounded-full blur-3xl pointer-events-none" style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.12), transparent)' }} />
        <div className="absolute -bottom-10 left-20  w-60 h-60 rounded-full blur-3xl pointer-events-none" style={{ background: 'radial-gradient(circle, rgba(8,145,178,0.08), transparent)' }} />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-xl">
            <div
              className="inline-flex items-center gap-2 text-xs font-semibold text-purple-300 px-3 py-1.5 rounded-full mb-5"
              style={{ background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Sepolia Testnet · Chain {SEPOLIA_CHAIN_ID}</span>
            </div>
            <h2
              className="text-3xl md:text-4xl font-bold text-white mb-3 leading-tight"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              The NFT<br />
              <span className="gradient-text">Auction House</span>
            </h2>
            <p className="text-slate-300/90 text-sm md:text-base leading-relaxed mb-6 max-w-lg">
              List your ERC-721 NFTs, bid on-chain, and get paid directly to your wallet.
              Last-minute bids extend the auction by 5 minutes, so nobody gets sniped.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/explore"
                className="inline-flex items-center gap-2 text-white font-semibold text-sm px-5 py-2.5 rounded-xl transition-all duration-200 hover:brightness-110 hover:shadow-lg hover:shadow-purple-500/20"
                style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
              >
                <span>Explore Auctions</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/create"
                className="inline-flex items-center gap-2 text-slate-200 hover:text-white hover:bg-white/10 font-medium text-sm px-5 py-2.5 rounded-xl transition-all duration-200"
                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}
              >
                <Plus className="w-4 h-4" />
                <span>List an NFT</span>
              </Link>
            </div>
          </div>

          {/* Contract info card */}
          <div
            className="rounded-2xl p-5 lg:w-72 shrink-0 space-y-3"
            style={{ background: 'rgba(5,5,10,0.6)', border: '1px solid rgba(139,92,246,0.2)' }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Marketplace Contract</span>
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded"
                style={{ background: 'rgba(52,211,153,0.1)', color: '#34d399', border: '1px solid rgba(52,211,153,0.25)' }}
              >
                Active
              </span>
            </div>
            <div
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
            >
              <span className="font-mono text-xs text-slate-300 truncate">
                {contractAddress ? truncateAddress(contractAddress) : 'Not configured'}
              </span>
              {contractAddress && (
                <a href={etherscanLink('address', contractAddress)} target="_blank" rel="noreferrer"
                  aria-label="View contract on Etherscan"
                  className="text-slate-500 hover:text-purple-400 transition-colors shrink-0">
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-400">Anti-snipe extension</span>
              <span className="text-slate-200 font-mono font-semibold">5 min</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Protocol fee</span>
              <span className="text-slate-200 font-mono font-semibold">
                {stats.feePct !== null ? `${stats.feePct}%` : '—'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Error */}
      {error && (
        <div className="px-4 py-3 rounded-2xl flex flex-wrap items-center justify-between gap-3"
          style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5' }}>
          <p className="text-sm">{error}</p>
          <button onClick={fetchData} className="bg-red-600 hover:bg-red-500 text-white px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer">Retry</button>
        </div>
      )}

      {/* Stat cards */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-28 rounded-2xl animate-pulse" style={{ background: 'rgba(255,255,255,0.03)' }} />)}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 items-stretch">
          {statCards.map(({ label, value, decimals, icon: Icon, color, suffix }) => (
            <div
              key={label}
              className="p-5 rounded-2xl flex flex-col justify-between h-full min-h-[116px] transition-all duration-200 hover:-translate-y-0.5 hover:border-purple-500/30 hover:bg-white/[0.04]"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-medium text-slate-400 leading-snug">{label}</span>
                <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0" style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
                  <Icon className="w-4 h-4" style={{ color }} />
                </div>
              </div>
              <p className="text-2xl font-bold text-white tabular-nums leading-tight" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
                <AnimatedNumber value={value} decimals={decimals} suffix={suffix || ''} />
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Volume Chart */}
      {!loading && (
        <div className="rounded-2xl p-6" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="text-sm font-semibold text-white">Recent Auction Volume</h3>
              <p className="text-xs text-slate-400 mt-0.5">Highest bid or starting price across recent auctions (ETH)</p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="text-xs text-slate-400 font-mono px-2.5 py-1 rounded-lg"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}
              >
                {chartData.length} {chartData.length === 1 ? 'auction' : 'auctions'}
              </span>
              <button onClick={fetchData}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white px-2.5 py-1 rounded-lg cursor-pointer transition-colors"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)' }}
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
            </div>
          </div>
          <div className="relative">
            {chartData.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
                <p className="text-xs text-slate-500 px-3.5 py-2 rounded-xl" style={{ background: 'rgba(5,5,10,0.95)', border: '1px solid rgba(255,255,255,0.07)' }}>
                  Volume data will appear once auctions are created on-chain.
                </p>
              </div>
            )}
            <ResponsiveContainer width="100%" height={190}>
              <AreaChart data={chartData.length > 0 ? chartData : flatChartData} margin={{ top: 6, right: 8, bottom: 0, left: -12 }}>
                <defs>
                  <linearGradient id="purpleGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#7c3aed" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#7c3aed" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => v === 0 ? '' : v.toFixed(3)} />
                <Tooltip content={<ChartTooltip />} />
                <Area type="monotone" dataKey="eth" stroke="#7c3aed" strokeWidth={2} fill="url(#purpleGrad)"
                  dot={{ fill: '#7c3aed', r: 3, strokeWidth: 0 }} activeDot={{ r: 5, fill: '#a855f7' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Latest Auctions */}
      <div>
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-base font-semibold text-white">Latest Auctions</h3>
          <Link to="/explore" className="inline-flex items-center gap-1 text-xs font-medium text-purple-400 hover:text-purple-300 transition-colors">
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
            {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}
          </div>
        ) : auctions.length > 0 ? (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
            {auctions.slice(0, 8).map((a, i) => <AuctionCard key={a.id} auction={a} index={i} onClick={setSelected} />)}
          </div>
        ) : (
          <div
            className="rounded-2xl p-12 text-center"
            style={{ background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(255,255,255,0.08)' }}
          >
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5"
              style={{ background: 'rgba(124,58,237,0.1)', border: '1px solid rgba(124,58,237,0.25)' }}
            >
              <Gavel className="w-6 h-6 text-purple-400" />
            </div>
            <h4 className="text-sm font-semibold text-white mb-1.5">No auctions yet</h4>
            <p className="text-xs text-slate-400 mb-6 max-w-xs mx-auto leading-relaxed">
              No auctions yet. Be the first to list one on Sepolia.
            </p>
            <Link to="/create"
              className="inline-flex items-center gap-2 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition-all duration-200 hover:brightness-110 hover:shadow-lg hover:shadow-purple-500/20"
              style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>List an NFT</span>
            </Link>
          </div>
        )}
      </div>

      <AnimatePresence>
        {selected && <AuctionModal auction={selected} onClose={() => setSelected(null)} onRefresh={fetchData} />}
      </AnimatePresence>
    </motion.div>
  );
}
