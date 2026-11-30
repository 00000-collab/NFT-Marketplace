import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Menu, ChevronDown, Copy, ExternalLink,
  ArrowLeftRight, LogOut, AlertTriangle, Wallet,
} from 'lucide-react';
import { useWallet, SEPOLIA_CHAIN_ID } from '../context/WalletContext';
import { etherscanLink, truncateAddress, friendlyError } from '../utils/helpers';

const PAGE_TITLES = {
  '/':            'Home',
  '/explore':     'Explore Marketplace',
  '/create':      'Create & List NFT',
  '/my-auctions': 'My NFTs & Auctions',
  '/my-wallet':   'My Wallet',
  '/admin':       'Admin Console',
};

function copyToClipboard(text) {
  navigator.clipboard?.writeText(text).catch(() => {
    const el = document.createElement('textarea');
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  });
}

function WalletDropdown({ address, chainId, onClose, disconnect }) {
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [onClose]);

  const items = [
    {
      icon: Copy, label: 'Copy address', action: () => {
        copyToClipboard(address);
        toast.success('Address copied');
        onClose();
      }
    },
    {
      icon: ExternalLink, label: 'View on Etherscan', action: () => {
        window.open(etherscanLink('address', address), '_blank', 'noreferrer');
        onClose();
      }
    },
    {
      icon: ArrowLeftRight, label: 'Switch account', action: async () => {
        onClose();
        try {
          await window.ethereum.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] });
        } catch (e) { if (e.code !== 4001) toast.error(friendlyError(e)); }
      }
    },
    {
      icon: LogOut, label: 'Disconnect', danger: true, action: async () => {
        onClose();
        await disconnect();
        toast.success('Wallet disconnected');
      }
    },
  ];

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.97 }}
      transition={{ duration: 0.13 }}
      className="absolute right-0 top-full mt-2 w-56 rounded-2xl overflow-hidden z-50"
      style={{
        background: 'rgba(10,10,20,0.95)',
        border: '1px solid rgba(139,92,246,0.25)',
        backdropFilter: 'blur(20px)',
        boxShadow: '0 20px 60px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.03)',
      }}
    >
      <div className="px-4 py-3.5 border-b border-white/[0.06]">
        <p className="text-[11px] uppercase tracking-widest text-slate-500 font-semibold mb-1">
          Connected
        </p>
        <p className="text-sm text-slate-200 font-mono">{truncateAddress(address)}</p>
        <p className="text-xs text-emerald-400 mt-0.5 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          {chainId === SEPOLIA_CHAIN_ID ? 'Sepolia Testnet' : `Chain ${chainId}`}
        </p>
      </div>
      <div className="p-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              onClick={item.action}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] text-left transition-colors cursor-pointer ${
                item.danger
                  ? 'text-red-400 hover:bg-red-500/10'
                  : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}

export default function Navbar({ onMenuToggle }) {
  const { pathname } = useLocation();
  const {
    address, chainId, isConnected, isConnecting,
    connect, disconnect, switchToSepolia, connectError, clearConnectError,
  } = useWallet();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const isSepolia    = chainId === SEPOLIA_CHAIN_ID;
  const wrongNetwork = isConnected && chainId !== null && !isSepolia;
  const pageTitle    = PAGE_TITLES[pathname] || 'Gavel';

  const handleConnect = async () => {
    clearConnectError();
    const ok = await connect();
    if (!ok && connectError) toast.error(connectError);
  };

  const handleSwitch = async () => {
    setSwitching(true);
    try { await switchToSepolia(); }
    catch (e) { toast.error(friendlyError(e)); }
    finally { setSwitching(false); }
  };

  return (
    <header
      className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 md:px-8 h-16 border-b"
      style={{
        background: 'rgba(5,5,10,0.85)',
        borderColor: 'rgba(255,255,255,0.06)',
        backdropFilter: 'blur(20px)',
      }}
    >
      {/* Left */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onMenuToggle}
          className="md:hidden p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-400 hover:text-white cursor-pointer transition-colors border border-white/[0.06]"
          aria-label="Open menu"
        >
          <Menu className="w-4 h-4" />
        </button>
        <h1 className="text-base md:text-lg font-semibold text-white tracking-tight truncate">
          {pageTitle}
        </h1>
      </div>

      {/* Right */}
      <div className="flex items-center gap-2.5 shrink-0">
        {wrongNetwork && (
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs"
            style={{
              background: 'rgba(239,68,68,0.1)',
              border: '1px solid rgba(239,68,68,0.3)',
              color: '#fca5a5',
            }}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span className="hidden sm:inline font-medium">Wrong network</span>
            <button
              onClick={handleSwitch}
              disabled={switching}
              className="bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-medium px-2.5 py-1 rounded-lg text-xs cursor-pointer transition-colors"
            >
              {switching ? 'Switching…' : 'Switch'}
            </button>
          </div>
        )}

        {isConnected ? (
          <div className="relative">
            <button
              onClick={() => setDropdownOpen((v) => !v)}
              className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm cursor-pointer transition-all border"
              style={{
                background: 'rgba(255,255,255,0.04)',
                borderColor: dropdownOpen ? 'rgba(139,92,246,0.5)' : 'rgba(255,255,255,0.08)',
                color: '#e2e8f0',
              }}
            >
              <span className={`w-2 h-2 rounded-full ${isSepolia ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              <span className="font-mono text-[13px]">{truncateAddress(address)}</span>
              {isSepolia && <span className="text-slate-500 hidden sm:inline text-xs border-l border-white/10 pl-2.5">Sepolia</span>}
              <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
            </button>
            <AnimatePresence>
              {dropdownOpen && (
                <WalletDropdown
                  address={address}
                  chainId={chainId}
                  onClose={() => setDropdownOpen(false)}
                  disconnect={disconnect}
                />
              )}
            </AnimatePresence>
          </div>
        ) : (
          <button
            onClick={handleConnect}
            disabled={isConnecting}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer transition-all duration-200 hover:brightness-110 hover:shadow-lg hover:shadow-purple-500/20 disabled:opacity-60 text-white"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
          >
            {isConnecting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                <span>Connecting…</span>
              </>
            ) : (
              <>
                <Wallet className="w-4 h-4" />
                <span>Connect Wallet</span>
              </>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
