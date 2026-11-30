import deployed from './deployed.json';

export const APP_NAME = 'Gavel';
export const APP_TAGLINE = 'Collect. Bid. Own.';
export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_CHAIN_ID_HEX = '0xaa36a7';
export const NETWORK_ID = SEPOLIA_CHAIN_ID;
export const NETWORK_NAME = 'Sepolia';
export const MARKETPLACE_ADDRESS = (deployed && deployed.address) ? deployed.address : '';
export const NFT_CONTRACT_ADDRESS = (import.meta.env.VITE_NFT_CONTRACT_ADDRESS || '').trim();
export const UPLOAD_API_BASE = (import.meta.env.VITE_UPLOAD_API_URL || '').replace(/\/$/, '');
