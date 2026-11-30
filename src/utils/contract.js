import { ethers } from 'ethers';
import nftMarketplaceAbi from '../artifacts/NFTMarketplace.json';
import deployed from './deployed.json';
import { SEPOLIA_RPC_PUBLIC } from '../context/WalletContext';

export const SEPOLIA_CHAIN_ID     = 11155111;
export const SEPOLIA_CHAIN_ID_HEX = '0xaa36a7';

let CONTRACT_ADDRESS = deployed?.address?.trim() ?? '';

export function setContractAddress(addr) {
  CONTRACT_ADDRESS = addr ? addr.trim() : '';
}
export function getContractAddress() {
  return CONTRACT_ADDRESS;
}
export function getDeployedInfo() {
  return {
    address: CONTRACT_ADDRESS,
    chainId: deployed?.chainId ?? SEPOLIA_CHAIN_ID,
    network: deployed?.network ?? 'sepolia',
  };
}

/** Public read-only provider — no wallet required */
export function getReadOnlyProvider() {
  return new ethers.JsonRpcProvider(SEPOLIA_RPC_PUBLIC);
}

/** Read-only contract — for Dashboard / Explore when no wallet is connected */
export function getReadOnlyContract() {
  const addr = CONTRACT_ADDRESS;
  if (!addr || !ethers.isAddress(addr)) {
    throw Object.assign(new Error('Contract not deployed on this network'), {
      code: 'CONTRACT_NOT_DEPLOYED',
    });
  }
  const provider = getReadOnlyProvider();
  return new ethers.Contract(addr, nftMarketplaceAbi.abi, provider);
}

export async function switchToSepolia() {
  if (!window.ethereum) throw new Error('MetaMask not installed.');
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
}

export async function verifyContractDeployment(provider, address = CONTRACT_ADDRESS) {
  if (!address || !ethers.isAddress(address)) {
    throw Object.assign(new Error('Contract not deployed on this network'), {
      code: 'CONTRACT_NOT_DEPLOYED',
    });
  }
  const code = await provider.getCode(address);
  if (!code || code === '0x') {
    throw Object.assign(new Error('Contract not deployed on this network'), {
      code: 'CONTRACT_NOT_DEPLOYED',
    });
  }
  return true;
}

/**
 * initContract — requires a connected wallet (signer).
 * Pass { signer, provider } from WalletContext directly to avoid duplicate
 * eth_requestAccounts calls.
 */
export async function initContract({ signer, provider } = {}) {
  // If signer + provider already supplied by context, use them
  if (signer && provider) {
    const network = await provider.getNetwork();
    const chainId = Number(network.chainId);
    if (chainId !== SEPOLIA_CHAIN_ID) {
      throw Object.assign(
        new Error(`Wrong network (Chain ID ${chainId}). Switch to Sepolia.`),
        { code: 'WRONG_NETWORK', chainId }
      );
    }
    await verifyContractDeployment(provider, CONTRACT_ADDRESS);
    const contract = new ethers.Contract(CONTRACT_ADDRESS, nftMarketplaceAbi.abi, signer);
    return { provider, signer, contract, chainId, address: CONTRACT_ADDRESS };
  }

  // Fallback: build from window.ethereum (legacy callers)
  if (!window.ethereum) throw new Error('MetaMask not installed.');
  const p = new ethers.BrowserProvider(window.ethereum);
  const accounts = await p.send('eth_accounts', []);
  if (!accounts || accounts.length === 0) {
    throw Object.assign(new Error('Wallet not connected.'), { code: 'NOT_CONNECTED' });
  }
  const network = await p.getNetwork();
  const chainId = Number(network.chainId);
  if (chainId !== SEPOLIA_CHAIN_ID) {
    throw Object.assign(
      new Error(`Wrong network (Chain ID ${chainId}). Switch to Sepolia.`),
      { code: 'WRONG_NETWORK', chainId }
    );
  }
  await verifyContractDeployment(p, CONTRACT_ADDRESS);
  const s = await p.getSigner();
  const contract = new ethers.Contract(CONTRACT_ADDRESS, nftMarketplaceAbi.abi, s);
  return { provider: p, signer: s, contract, chainId, address: CONTRACT_ADDRESS };
}

// Legacy compat shim
export async function connectWalletOnly() {
  if (!window.ethereum) throw new Error('MetaMask not installed.');
  const p = new ethers.BrowserProvider(window.ethereum);
  const accounts = await p.send('eth_accounts', []);
  const network  = await p.getNetwork();
  const chainId  = Number(network.chainId);
  if (!accounts || accounts.length === 0) {
    return { provider: p, signer: null, address: null, chainId, isSepolia: chainId === SEPOLIA_CHAIN_ID };
  }
  const signer  = await p.getSigner();
  const address = await signer.getAddress();
  return { provider: p, signer, address, chainId, isSepolia: chainId === SEPOLIA_CHAIN_ID };
}

export function resetContract() { /* retained for compat */ }
