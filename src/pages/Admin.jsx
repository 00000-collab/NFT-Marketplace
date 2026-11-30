import React, { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { ShieldCheck, RefreshCw, ArrowDownToLine, Lock } from 'lucide-react';
import { initContract } from '../utils/contract';
import { friendlyError } from '../utils/helpers';
import { useWallet } from '../context/WalletContext';
import NetworkGuard from '../components/NetworkGuard';
import AnimatedNumber from '../components/AnimatedNumber';

const cardSt = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' };

export default function Admin() {
  const wallet = useWallet();
  const [loading, setLoading]     = useState(true);
  const [isOwner, setIsOwner]     = useState(false);
  const [data, setData]           = useState({ totalAuctions: 0, liveAuctions: 0, feeRate: null, commission: 0, volume: 0, ownerBalance: '0' });
  const [error, setError]         = useState(null);
  const [withdrawing, setWithdrawing] = useState(false);

  const fetchData = useCallback(async () => {
    if (!wallet.signer || !wallet.provider) return;
    setLoading(true); setError(null);
    try {
      const { contract, signer } = await initContract({ signer: wallet.signer, provider: wallet.provider });
      const userAddr = await signer.getAddress();
      const owner    = await contract.owner();
      const owned    = userAddr.toLowerCase() === owner.toLowerCase();
      setIsOwner(owned);
      if (!owned) { setLoading(false); return; }

      const [countRaw, feeRaw, ownerBal] = await Promise.all([contract.auctionCount(), contract.FEE(), contract.getBalance(owner)]);
      const count   = Number(countRaw);
      const feeRate = Number(feeRaw);
      const now     = Math.floor(Date.now() / 1000);

      let volume = 0, comm = 0, live = 0;
      for (let i = 1; i <= count; i++) {
        const a = await contract.getAuction(i);
        const bid = Number(ethers.formatEther(a.highestBid));
        volume += bid;
        if (a.active && Number(a.endTime) > now) live++;
        if (!a.active && a.highestBidder !== ethers.ZeroAddress) comm += (bid * feeRate) / 100;
      }

      setData({ totalAuctions: count, liveAuctions: live, feeRate, commission: comm, volume, ownerBalance: ethers.formatEther(ownerBal) });
    } catch (e) {
      setError(e?.code === 'CONTRACT_NOT_DEPLOYED' || e?.message?.includes('could not decode')
        ? 'Contract not deployed on this network' : friendlyError(e));
    } finally { setLoading(false); }
  }, [wallet.signer, wallet.provider]);

  useEffect(() => { fetchData(); }, [fetchData, wallet.address, wallet.chainId]);

  const handleWithdraw = async () => {
    setWithdrawing(true);
    try {
      const { contract } = await initContract();
      toast.loading('Withdrawing commission…', { id: 'admin-w' });
      const tx = await contract.withdraw();
      await tx.wait();
      toast.success('Commission withdrawn!', { id: 'admin-w' });
      fetchData();
    } catch (e) {
      toast.error(friendlyError(e), { id: 'admin-w' });
    } finally { setWithdrawing(false); }
  };

  const statCards = [
    { label: 'Platform Auctions', value: data.totalAuctions, decimals: 0, sub: `${data.liveAuctions} live now`, color: '#7c3aed' },
    { label: 'Total Volume',      value: data.volume,        decimals: 4, suffix: ' ETH', color: '#06b6d4' },
    { label: data.feeRate !== null ? `Earned Commission (${data.feeRate}%)` : 'Earned Commission', value: data.commission, decimals: 4, suffix: ' ETH', color: '#a855f7' },
    { label: 'Withdrawable Commission', value: parseFloat(data.ownerBalance), decimals: 4, suffix: ' ETH', color: '#10b981', isWithdraw: true },
  ];

  return (
    <NetworkGuard>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 max-w-4xl mx-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'rgba(124,58,237,0.15)', border: '1px solid rgba(124,58,237,0.3)' }}>
              <ShieldCheck className="w-4.5 h-4.5 text-purple-400" />
            </div>
            <h2 className="text-xl font-bold text-white">Admin Console</h2>
          </div>
          <button onClick={fetchData} className="inline-flex items-center gap-1.5 text-sm text-purple-400 hover:text-purple-300 cursor-pointer transition-colors">
            <RefreshCw className="w-3.5 h-3.5" /><span>Refresh</span>
          </button>
        </div>

        {error && (
          <div className="px-4 py-3 rounded-2xl flex items-center justify-between"
            style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5' }}>
            <p className="text-sm">{error}</p>
            <button onClick={fetchData} className="bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded-lg text-xs cursor-pointer">Retry</button>
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-28 rounded-2xl animate-pulse" style={{ background: 'rgba(255,255,255,0.03)' }} />)}
          </div>
        ) : !error && !isOwner ? (
          <div className="rounded-2xl p-14 text-center" style={cardSt}>
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5"
              style={{ background: 'rgba(124,58,237,0.1)', border: '1px solid rgba(124,58,237,0.25)' }}>
              <Lock className="w-6 h-6 text-purple-400" />
            </div>
            <h3 className="text-lg font-semibold text-white mb-2">Admin Only</h3>
            <p className="text-slate-500 text-sm max-w-sm mx-auto">This panel is restricted to the marketplace contract owner.</p>
          </div>
        ) : !error ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {statCards.map(({ label, value, decimals, suffix, sub, color, isWithdraw }) => (
              <div key={label} className="p-5 rounded-2xl flex flex-col justify-between" style={cardSt}>
                <div>
                  <p className="text-xs text-slate-500 font-medium mb-2">{label}</p>
                  <p className="text-2xl font-bold text-white tabular-nums">
                    <AnimatedNumber value={value} decimals={decimals} suffix={suffix || ''} />
                  </p>
                  {sub && <p className="text-xs mt-1" style={{ color }}>{sub}</p>}
                </div>
                {isWithdraw && (
                  <button
                    onClick={handleWithdraw}
                    disabled={withdrawing || parseFloat(data.ownerBalance) <= 0}
                    className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all disabled:opacity-40"
                    style={{ background: 'linear-gradient(135deg, #0891b2, #7c3aed)', color: 'white' }}
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                    <span>{withdrawing ? 'Withdrawing…' : 'Withdraw Commission'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : null}
      </motion.div>
    </NetworkGuard>
  );
}
