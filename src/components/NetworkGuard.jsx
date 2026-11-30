import React from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Wallet, ArrowUpRight, Tag, Gavel, Landmark, AlertTriangle } from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { friendlyError } from '../utils/helpers';

function ConnectScreen() {
  const { connect, isConnecting, connectError, clearConnectError } = useWallet();
  const hasMetaMask = typeof window !== 'undefined' && Boolean(window.ethereum);

  const handleConnect = async () => {
    clearConnectError();
    await connect();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center min-h-[70vh] text-center px-4"
    >
      {/* Glow orb */}
      <div className="relative mb-8">
        <div
          className="w-20 h-20 rounded-2xl flex items-center justify-center glow-purple"
          style={{ background: 'linear-gradient(135deg, #7c3aed20, #0891b220)', border: '1px solid rgba(139,92,246,0.3)' }}
        >
          <Wallet className="w-8 h-8 text-purple-400" />
        </div>
        <div className="absolute -inset-4 rounded-full blur-2xl opacity-20" style={{ background: 'radial-gradient(circle, #7c3aed, transparent)' }} />
      </div>

      <h2 className="text-3xl font-bold text-white mb-3" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
        Connect your wallet
      </h2>
      <p className="text-slate-400 max-w-md mb-8 text-sm leading-relaxed">
        This section requires an active MetaMask wallet connected to the{' '}
        <span className="text-purple-400 font-medium">Sepolia testnet</span>.
      </p>

      {!hasMetaMask ? (
        <div className="space-y-4">
          <p className="text-amber-400 text-sm font-medium">MetaMask extension not detected.</p>
          <a
            href="https://metamask.io/download/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-white font-semibold text-sm px-6 py-3 rounded-xl transition-all"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
          >
            Install MetaMask
            <ArrowUpRight className="w-4 h-4" />
          </a>
        </div>
      ) : (
        <>
          <button
            onClick={handleConnect}
            disabled={isConnecting}
            className="inline-flex items-center gap-2.5 text-white font-semibold px-8 py-3.5 rounded-xl cursor-pointer text-sm transition-all disabled:opacity-60"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
          >
            {isConnecting ? (
              <>
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                <span>Connecting…</span>
              </>
            ) : (
              <>
                <Wallet className="w-4 h-4" />
                <span>Connect MetaMask</span>
              </>
            )}
          </button>
          {connectError && (
            <div className="mt-4 max-w-sm px-4 py-3 rounded-xl text-red-300 text-xs" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)' }}>
              {connectError}
            </div>
          )}
        </>
      )}

      <div className="mt-14 grid sm:grid-cols-3 gap-4 max-w-2xl w-full text-left">
        {[
          { icon: Tag,      title: 'List an NFT',        desc: 'Put ERC-721 NFTs up for timed on-chain auctions.' },
          { icon: Gavel,    title: 'Place Bids',         desc: 'Bid on-chain with 5-minute anti-snipe protection.' },
          { icon: Landmark, title: 'Withdraw Funds',     desc: 'Claim ETH payouts directly to your wallet.' },
        ].map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="p-4 rounded-2xl"
            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
          >
            <Icon className="w-4 h-4 text-purple-400 mb-2.5" />
            <p className="font-semibold text-white text-sm">{title}</p>
            <p className="text-slate-500 text-xs mt-1 leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

function WrongNetworkScreen() {
  const { switchToSepolia, chainId } = useWallet();
  const [switching, setSwitching] = React.useState(false);

  const handleSwitch = async () => {
    setSwitching(true);
    try { await switchToSepolia(); }
    catch (e) { toast.error(friendlyError(e)); }
    finally { setSwitching(false); }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center min-h-[70vh] text-center px-4"
    >
      <div
        className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6"
        style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)' }}
      >
        <AlertTriangle className="w-7 h-7 text-red-400" />
      </div>
      <h2 className="text-2xl font-bold text-white mb-2">Wrong Network</h2>
      <p className="text-slate-400 max-w-sm mb-6 text-sm leading-relaxed">
        Your wallet is on Chain ID <span className="text-red-300 font-mono">{chainId}</span>.
        Switch to <span className="text-purple-300 font-medium">Sepolia (11155111)</span> to continue.
      </p>
      <button
        onClick={handleSwitch}
        disabled={switching}
        className="text-white font-semibold text-sm px-6 py-3 rounded-xl cursor-pointer transition-all disabled:opacity-50"
        style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
      >
        {switching ? 'Switching…' : 'Switch to Sepolia'}
      </button>
    </motion.div>
  );
}

export default function NetworkGuard({ children }) {
  const { isConnected, isSepolia } = useWallet();
  if (!isConnected) return <ConnectScreen />;
  if (!isSepolia)   return <WrongNetworkScreen />;
  return children;
}

export { ConnectScreen, WrongNetworkScreen };
