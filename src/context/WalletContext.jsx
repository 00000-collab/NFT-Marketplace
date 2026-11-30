/**
 * WalletContext — professional dApp wallet management
 *
 * Rules:
 *  - Never calls eth_requestAccounts automatically.
 *  - On mount: if localStorage flag "walletConnected" === "true", silently
 *    restore with eth_accounts. Otherwise stay disconnected.
 *  - connect(): called only on user click → eth_requestAccounts.
 *  - disconnect(): clears state + localStorage + calls wallet_revokePermissions.
 *  - Listens to accountsChanged / chainChanged without window.location.reload().
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { ethers } from 'ethers';

export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_CHAIN_ID_HEX = '0xaa36a7';
export const SEPOLIA_RPC_PUBLIC =
  (import.meta.env?.VITE_SEPOLIA_RPC_URL || '').trim() ||
  'https://ethereum-sepolia-rpc.publicnode.com';
const LS_KEY = 'walletConnected';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeProvider() {
  if (typeof window !== 'undefined' && window.ethereum) {
    return new ethers.BrowserProvider(window.ethereum);
  }
  return null;
}

function makeReadOnlyProvider() {
  try {
    return new ethers.JsonRpcProvider(SEPOLIA_RPC_PUBLIC);
  } catch {
    return null;
  }
}

export function friendlyConnectError(err) {
  const code = err?.code ?? err?.error?.code;
  const msg = err?.message ?? '';
  if (code === 4001 || msg.includes('rejected') || msg.includes('denied')) {
    return 'Connection cancelled. Click "Connect Wallet" whenever you’re ready.';
  }
  if (code === -32002 || msg.includes('-32002') || msg.includes('already pending')) {
    return 'MetaMask already has a request open. Check your extension to approve or reject it.';
  }
  if (!window.ethereum) {
    return 'MetaMask is not installed. Please install it to connect.';
  }
  return msg.length > 120 ? msg.slice(0, 120) + '…' : (msg || 'Something went wrong while connecting.');
}

// ─── Context ──────────────────────────────────────────────────────────────────

export const WalletContext = createContext(null);

export function WalletProvider({ children }) {
  const [address, setAddress]           = useState(null);
  const [chainId, setChainId]           = useState(null);
  const [provider, setProvider]         = useState(null);
  const [signer, setSigner]             = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectError, setConnectError] = useState(null);
  // Read-only provider for public pages (Dashboard, Explore) when wallet not connected
  const [readOnlyProvider]              = useState(() => makeReadOnlyProvider());

  const listenersAttached = useRef(false);

  // ── Core: build state from an array of accounts ────────────────────────────
  const applyAccounts = useCallback(async (accounts) => {
    if (!accounts || accounts.length === 0) {
      setAddress(null);
      setSigner(null);
      setProvider(null);
      setChainId(null);
      return;
    }
    const p = makeProvider();
    if (!p) return;
    try {
      const net = await p.getNetwork();
      const s = await p.getSigner();
      setProvider(p);
      setSigner(s);
      setAddress(accounts[0]);
      setChainId(Number(net.chainId));
    } catch (e) {
      console.warn('[WalletContext] applyAccounts error:', e.message);
    }
  }, []);

  // ── MetaMask event listeners ────────────────────────────────────────────────
  const attachListeners = useCallback(() => {
    if (listenersAttached.current || !window.ethereum) return;
    listenersAttached.current = true;

    const handleAccountsChanged = async (accounts) => {
      if (!accounts || accounts.length === 0) {
        // User switched to no account or revoked in MetaMask
        await disconnect(false); // silent — no revokePermissions
      } else {
        await applyAccounts(accounts);
      }
    };

    const handleChainChanged = async (hexChainId) => {
      const id = parseInt(hexChainId, 16);
      setChainId(id);
      // Rebuild provider + signer for the new chain
      const p = makeProvider();
      if (!p) return;
      try {
        const s = await p.getSigner();
        setProvider(p);
        setSigner(s);
      } catch {
        // Signer unavailable on new chain (e.g. not connected)
        setSigner(null);
      }
    };

    window.ethereum.on('accountsChanged', handleAccountsChanged);
    window.ethereum.on('chainChanged', handleChainChanged);

    return () => {
      window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
      window.ethereum.removeListener('chainChanged', handleChainChanged);
      listenersAttached.current = false;
    };
  }, [applyAccounts]);

  // ── On mount: silent restore if flag is set ─────────────────────────────────
  useEffect(() => {
    const cleanup = attachListeners();

    const wasConnected = localStorage.getItem(LS_KEY) === 'true';
    if (wasConnected && window.ethereum) {
      window.ethereum
        .request({ method: 'eth_accounts' })
        .then((accounts) => {
          if (accounts && accounts.length > 0) {
            applyAccounts(accounts);
          } else {
            // Flag stale (user removed the site from MetaMask manually)
            localStorage.removeItem(LS_KEY);
          }
        })
        .catch(() => localStorage.removeItem(LS_KEY));
    }

    return cleanup;
  }, [attachListeners, applyAccounts]);

  // ── connect() ───────────────────────────────────────────────────────────────
  const connect = useCallback(async () => {
    if (!window.ethereum) {
      setConnectError('MetaMask is not installed. Please install MetaMask to continue.');
      return false;
    }
    setIsConnecting(true);
    setConnectError(null);
    try {
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      await applyAccounts(accounts);
      localStorage.setItem(LS_KEY, 'true');
      return true;
    } catch (e) {
      setConnectError(friendlyConnectError(e));
      return false;
    } finally {
      setIsConnecting(false);
    }
  }, [applyAccounts]);

  // ── disconnect() ─────────────────────────────────────────────────────────────
  const disconnect = useCallback(async (revokePermissions = true) => {
    if (revokePermissions && window.ethereum) {
      try {
        await window.ethereum.request({
          method: 'wallet_revokePermissions',
          params: [{ eth_accounts: {} }],
        });
      } catch {
        // wallet_revokePermissions may not be supported on older MetaMask — ignore
      }
    }
    localStorage.removeItem(LS_KEY);
    setAddress(null);
    setSigner(null);
    setProvider(null);
    setChainId(null);
    setConnectError(null);
  }, []);

  // ── switchToSepolia() ────────────────────────────────────────────────────────
  const switchToSepolia = useCallback(async () => {
    if (!window.ethereum) return;
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
      });
    } catch (e) {
      if (e.code === 4902) {
        await window.ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: SEPOLIA_CHAIN_ID_HEX,
            chainName: 'Sepolia Testnet',
            nativeCurrency: { name: 'Sepolia ETH', symbol: 'ETH', decimals: 18 },
            rpcUrls: ['https://ethereum-sepolia-rpc.publicnode.com'],
            blockExplorerUrls: ['https://sepolia.etherscan.io'],
          }],
        });
      } else {
        throw e;
      }
    }
  }, []);

  const isSepolia   = chainId === SEPOLIA_CHAIN_ID;
  const isConnected = Boolean(address);

  const value = {
    address,
    chainId,
    provider,
    signer,
    isConnected,
    isConnecting,
    isSepolia,
    connectError,
    readOnlyProvider,
    connect,
    disconnect,
    switchToSepolia,
    clearConnectError: () => setConnectError(null),
  };

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside <WalletProvider>');
  return ctx;
}

export default WalletContext;
