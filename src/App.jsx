import React, { useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { WalletProvider } from './context/WalletContext';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import Explore from './pages/Explore';
import CreateAuction from './pages/CreateAuction';
import MyAuctions from './pages/MyAuctions';
import MyWallet from './pages/MyWallet';
import Admin from './pages/Admin';

export default function App() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <WalletProvider>
      <BrowserRouter>
        {/* Global radial-gradient ambient lighting */}
        <div className="fixed inset-0 pointer-events-none z-0">
          <div
            className="absolute -top-40 -left-40 w-[600px] h-[600px] rounded-full opacity-[0.07]"
            style={{ background: 'radial-gradient(circle, #7c3aed, transparent 70%)' }}
          />
          <div
            className="absolute top-1/2 -right-60 w-[500px] h-[500px] rounded-full opacity-[0.05]"
            style={{ background: 'radial-gradient(circle, #0891b2, transparent 70%)' }}
          />
        </div>

        <div className="relative z-10 flex min-h-screen bg-[#05050a] text-slate-200">
          <Sidebar isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />

          <div className="flex-1 flex flex-col min-w-0">
            <Navbar onMenuToggle={() => setMobileMenuOpen((v) => !v)} />
            <main className="flex-1 px-4 py-6 md:px-8 md:py-8 max-w-[1440px] w-full mx-auto">
              <Routes>
                <Route path="/"            element={<Dashboard />} />
                <Route path="/explore"     element={<Explore />} />
                <Route path="/create"      element={<CreateAuction />} />
                <Route path="/my-auctions" element={<MyAuctions />} />
                <Route path="/my-wallet"   element={<MyWallet />} />
                <Route path="/admin"       element={<Admin />} />
              </Routes>
            </main>
          </div>
        </div>

        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              background: '#0f0f1a',
              color: '#e2e8f0',
              border: '1px solid rgba(139,92,246,0.3)',
              borderRadius: '12px',
              fontSize: '13px',
              backdropFilter: 'blur(12px)',
            },
            success: { iconTheme: { primary: '#06b6d4', secondary: '#05050a' } },
            error:   { iconTheme: { primary: '#f43f5e', secondary: '#05050a' } },
          }}
        />
      </BrowserRouter>
    </WalletProvider>
  );
}
