import React, { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { RefreshCw, ExternalLink, ArrowDownToLine } from 'lucide-react';
import { initContract } from '../utils/contract';
import { friendlyError, etherscanLink } from '../utils/helpers';
import { useWallet } from '../context/WalletContext';
import NetworkGuard from '../components/NetworkGuard';
import AnimatedNumber from '../components/AnimatedNumber';

const cardSt = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' };

const EVT_COLORS = {
  Withdrawn:      '#06b6d4',
  AuctionEnded:   '#f59e0b',
  AuctionCreated: '#a855f7',
  BidPlaced:      '#7c3aed',
};

export default function MyWallet() {
  const wallet = useWallet();
  const [loading, setLoading]     = useState(true);
  const [info, setInfo]           = useState({ address: '', ethBalance: '0', withdrawable: '0' });
  const [events, setEvents]       = useState([]);
  const [error, setError]         = useState(null);
  const [withdrawing, setWithdrawing] = useState(false);

  const fetchData = useCallback(async () => {
    if (!wallet.signer || !wallet.provider) return;
    setLoading(true); setError(null);
    try {
      const { contract, signer, provider } = await initContract({ signer: wallet.signer, provider: wallet.provider });
      const address = await signer.getAddress();
      const lower   = address.toLowerCase();
      const [ethBal, wBal] = await Promise.all([provider.getBalance(address), contract.getBalance(address)]);
      setInfo({ address, ethBalance: ethers.formatEther(ethBal), withdrawable: ethers.formatEther(wBal) });

      const evtList = [];
      try {
        const [cL, bL, eL, wL] = await Promise.all([
          contract.queryFilter(contract.filters.AuctionCreated(), -50000),
          contract.queryFilter(contract.filters.NewBid(), -50000),
          contract.queryFilter(contract.filters.AuctionEnded(), -50000),
          contract.queryFilter(contract.filters.Withdrawn(), -50000),
        ]);
        for (const e of cL) if (e.args.seller.toLowerCase() === lower)
          evtList.push({ type: 'AuctionCreated', auctionId: Number(e.args.auctionId), amount: ethers.formatEther(e.args.startPrice), txHash: e.transactionHash, block: e.blockNumber });
        for (const e of bL) if (e.args.bidder.toLowerCase() === lower)
          evtList.push({ type: 'BidPlaced', auctionId: Number(e.args.auctionId), amount: ethers.formatEther(e.args.amount), txHash: e.transactionHash, block: e.blockNumber });
        for (const e of eL) if (e.args.winner.toLowerCase() === lower)
          evtList.push({ type: 'AuctionEnded', auctionId: Number(e.args.auctionId), amount: ethers.formatEther(e.args.amount), txHash: e.transactionHash, block: e.blockNumber });
        for (const e of wL) if (e.args.user.toLowerCase() === lower)
          evtList.push({ type: 'Withdrawn', auctionId: null, amount: ethers.formatEther(e.args.amount), txHash: e.transactionHash, block: e.blockNumber });
      } catch { /* RPC limit */ }

      evtList.sort((a, b) => b.block - a.block);
      setEvents(evtList.slice(0, 30));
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
      toast.loading('Confirm withdrawal in MetaMask…', { id: 'withdraw' });
      const tx = await contract.withdraw();
      toast.loading('Waiting for confirmation…', { id: 'withdraw' });
      await tx.wait();
      toast.success('Withdrawn successfully!', { id: 'withdraw' });
      fetchData();
    } catch (e) {
      toast.error(friendlyError(e), { id: 'withdraw' });
    } finally { setWithdrawing(false); }
  };

  return (
    <NetworkGuard>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 max-w-4xl mx-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">My Wallet</h2>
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
          <div className="grid gap-4 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-28 rounded-2xl animate-pulse" style={{ background: 'rgba(255,255,255,0.03)' }} />)}
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              {/* Address */}
              <div className="p-5 rounded-2xl col-span-full sm:col-span-1" style={cardSt}>
                <p className="text-xs text-slate-500 mb-1.5 font-medium uppercase tracking-wider">Connected Address</p>
                <p className="text-xs text-slate-200 font-mono break-all leading-relaxed">{info.address}</p>
                {info.address && (
                  <a href={etherscanLink('address', info.address)} target="_blank" rel="noreferrer"
                    className="inline-flex items-center gap-1 mt-2 text-xs text-purple-400 hover:text-purple-300 transition-colors">
                    <span>View on Etherscan</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {/* ETH Balance */}
              <div className="p-5 rounded-2xl" style={cardSt}>
                <p className="text-xs text-slate-500 mb-1.5 font-medium uppercase tracking-wider">Wallet Balance</p>
                <p className="text-2xl font-bold text-white tabular-nums">
                  <AnimatedNumber value={parseFloat(info.ethBalance)} decimals={4} suffix=" ETH" />
                </p>
              </div>

              {/* Withdrawable */}
              <div className="p-5 rounded-2xl flex flex-col justify-between" style={cardSt}>
                <div>
                  <p className="text-xs text-slate-500 mb-1.5 font-medium uppercase tracking-wider">Withdrawable</p>
                  <p className="text-2xl font-bold text-cyan-400 tabular-nums">
                    <AnimatedNumber value={parseFloat(info.withdrawable)} decimals={4} suffix=" ETH" />
                  </p>
                </div>
                <button
                  onClick={handleWithdraw}
                  disabled={withdrawing || parseFloat(info.withdrawable) <= 0}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-all disabled:opacity-40"
                  style={{ background: 'linear-gradient(135deg, #0891b2, #7c3aed)', color: 'white' }}
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  <span>{withdrawing ? 'Withdrawing…' : 'Withdraw'}</span>
                </button>
              </div>
            </div>

            {/* Event history */}
            <div className="p-5 rounded-2xl" style={cardSt}>
              <h3 className="text-sm font-semibold text-white mb-4">Transaction History</h3>
              {events.length === 0 ? (
                <p className="text-slate-500 text-sm py-6 text-center">No on-chain marketplace events recorded for this wallet yet.</p>
              ) : (
                <div className="space-y-2">
                  {events.map((e, i) => (
                    <motion.div key={`${e.txHash}-${i}`}
                      initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.025 }}
                      className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl"
                      style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="w-2 h-2 rounded-full" style={{ background: EVT_COLORS[e.type] || '#7c3aed' }} />
                          <span className="text-sm font-semibold" style={{ color: EVT_COLORS[e.type] || '#7c3aed' }}>{e.type}</span>
                          {e.auctionId !== null && <span className="text-slate-500 text-xs">Auction #{e.auctionId}</span>}
                        </div>
                        <p className="text-white text-sm font-mono font-semibold">{e.amount} ETH</p>
                      </div>
                      <a href={etherscanLink('tx', e.txHash)} target="_blank" rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-purple-400 hover:text-purple-300 shrink-0 transition-colors">
                        <span>Etherscan</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </motion.div>
    </NetworkGuard>
  );
}
