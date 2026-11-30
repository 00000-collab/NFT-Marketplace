import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Compass,
  PlusCircle,
  Gavel,
  Wallet,
  ShieldCheck,
  X,
} from 'lucide-react';
import { APP_NAME, APP_TAGLINE, SEPOLIA_CHAIN_ID } from '../utils/constants';

const links = [
  { to: '/',            label: 'Home',                icon: LayoutDashboard },
  { to: '/explore',     label: 'Explore Marketplace', icon: Compass         },
  { to: '/create',      label: 'Create / List NFT',   icon: PlusCircle      },
  { to: '/my-auctions', label: 'My NFTs & Auctions',  icon: Gavel           },
  { to: '/my-wallet',   label: 'My Wallet',           icon: Wallet          },
  { to: '/admin',       label: 'Admin',               icon: ShieldCheck     },
];

export default function Sidebar({ isOpen = false, onClose }) {
  const navContent = (
    <div className="flex flex-col h-full px-4 py-6">
      {/* Logo */}
      <div className="flex items-center justify-between mb-8 px-1">
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center glow-purple transition-transform duration-200 hover:scale-105"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
            aria-hidden="true"
          >
            <Gavel className="w-4.5 h-4.5 text-white" strokeWidth={2.25} />
          </div>
          <div>
            <span className="text-sm font-bold text-white tracking-tight block font-[Space_Grotesk]">
              {APP_NAME}
            </span>
            <span className="text-[11px] text-purple-300/80 font-medium">
              {APP_TAGLINE}
            </span>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="md:hidden p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 cursor-pointer transition-colors"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Nav label */}
      <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-600 mb-2.5 px-2">
        Marketplace
      </p>

      {/* Nav links */}
      <nav aria-label="Main navigation" className="flex-1 space-y-0.5">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={() => onClose?.()}
            className={({ isActive }) =>
              `group flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-purple-500/10 text-white border border-purple-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? 'text-purple-400' : 'text-slate-500 group-hover:text-slate-300'
                  }`}
                  strokeWidth={isActive ? 2 : 1.75}
                />
                <span>{label}</span>
                {isActive && (
                  <span className="ml-auto w-1.5 h-1.5 rounded-full bg-purple-400" />
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div className="mt-auto pt-4 border-t border-white/[0.06]">
        <div
          className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl"
          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span className="text-xs text-slate-200 font-medium truncate">Sepolia</span>
          </div>
          <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
            ID {SEPOLIA_CHAIN_ID}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside
        className="hidden md:flex w-60 shrink-0 flex-col sticky top-0 h-screen border-r"
        style={{
          background: 'rgba(5,5,10,0.95)',
          borderColor: 'rgba(255,255,255,0.06)',
          backdropFilter: 'blur(20px)',
        }}
      >
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <aside
            className="relative z-10 w-64 flex flex-col border-r"
            style={{
              background: 'rgba(8,8,16,0.98)',
              borderColor: 'rgba(255,255,255,0.06)',
            }}
          >
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
