import { ethers } from 'ethers';

export function ipfsToHttp(url) {
  if (!url) return '';
  if (url.startsWith('ipfs://')) {
    const cid = url.replace('ipfs://', '');
    return `https://gateway.ipfs.io/ipfs/${cid}`;
  }
  return url;
}

export async function getProvider() {
  if (!window.ethereum) throw new Error('MetaMask not detected');
  const provider = new ethers.BrowserProvider(window.ethereum);
  await provider.send('eth_requestAccounts', []);
  return provider;
}
