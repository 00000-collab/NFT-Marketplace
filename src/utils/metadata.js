import { ethers } from 'ethers';
import { UPLOAD_API_BASE } from './constants';

const STORAGE_KEY = 'nft_marketplace_metadata_v2';
const memoryCache = new Map();

export const IPFS_GATEWAYS = [
  ...(UPLOAD_API_BASE ? [`${UPLOAD_API_BASE}/ipfs/`] : []),
  '/ipfs/',
  'http://127.0.0.1:3001/ipfs/',
  'https://gateway.pinata.cloud/ipfs/',
  'https://ipfs.io/ipfs/',
  'https://cloudflare-ipfs.com/ipfs/',
  'https://dweb.link/ipfs/',
];

export const ERC721_ABI = [
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function getApproved(uint256 tokenId) view returns (address)',
  'function isApprovedForAll(address owner, address operator) view returns (bool)',
  'function approve(address to, uint256 tokenId)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function name() view returns (string)',
];

function cacheKey(nftAddress, tokenId) {
  return `${String(nftAddress).toLowerCase()}:${String(tokenId)}`;
}

function readStorageCache() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

export function saveAuctionMetadata(nftAddress, tokenId, metadata) {
  if (!nftAddress || tokenId === undefined || tokenId === null) return;
  const key = cacheKey(nftAddress, tokenId);
  const entry = {
    name: metadata.name || '',
    description: metadata.description || '',
    image: metadata.image || '',
    attributes: Array.isArray(metadata.attributes) ? metadata.attributes : [],
    tokenUri: metadata.tokenUri || '',
    updatedAt: Date.now(),
  };
  memoryCache.set(key, entry);
  try {
    const cache = readStorageCache();
    cache[key] = entry;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedMetadata(nftAddress, tokenId) {
  if (!nftAddress || tokenId === undefined || tokenId === null) return null;
  const key = cacheKey(nftAddress, tokenId);
  if (memoryCache.has(key)) {
    return memoryCache.get(key);
  }
  const cache = readStorageCache();
  if (cache[key]) {
    memoryCache.set(key, cache[key]);
    return cache[key];
  }
  return null;
}

export function extractIpfsPath(uri) {
  if (!uri || typeof uri !== 'string') return '';
  const trimmed = uri.trim();
  if (trimmed.startsWith('ipfs://ipfs/')) return trimmed.slice('ipfs://ipfs/'.length);
  if (trimmed.startsWith('ipfs://')) return trimmed.slice('ipfs://'.length);
  if (trimmed.startsWith('/ipfs/')) return trimmed.slice('/ipfs/'.length);
  const match = trimmed.match(/\/ipfs\/([^?#]+(?:\?[^#]*)?)/i);
  if (match) return match[1];
  return '';
}

export function ipfsToGatewayUrls(uri) {
  if (!uri || typeof uri !== 'string') return [];
  const trimmed = uri.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return [trimmed];

  const ipfsPath = extractIpfsPath(trimmed);
  if (ipfsPath) {
    const urls = IPFS_GATEWAYS.map((gw) => `${gw}${ipfsPath}`);
    if (trimmed.startsWith('http') && !urls.includes(trimmed)) {
      urls.unshift(trimmed);
    }
    return urls;
  }

  return [trimmed];
}

export function ipfsToHttp(uri, gatewayIndex = 0) {
  const urls = ipfsToGatewayUrls(uri);
  return urls[gatewayIndex] || urls[0] || '';
}

async function fetchWithTimeout(url, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchMetadataFromCandidates(uri) {
  const candidates = ipfsToGatewayUrls(uri);
  for (const httpUri of candidates) {
    if (!httpUri.startsWith('http') && !httpUri.startsWith('/')) continue;
    try {
      const res = await fetchWithTimeout(httpUri);
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('image/')) {
        return {
          name: '',
          description: '',
          image: httpUri,
          attributes: [],
        };
      }
      const meta = await res.json();
      return {
        name: meta.name || '',
        description: meta.description || '',
        image: meta.image || '',
        attributes: Array.isArray(meta.attributes) ? meta.attributes : [],
      };
    } catch {
      // Try next gateway
    }
  }
  return null;
}

export async function resolveNftMetadata(providerOrAddress, nftAddressOrTokenId, maybeTokenId) {
  let provider;
  let nftAddress;
  let tokenId;

  if (typeof providerOrAddress === 'string') {
    // Called as resolveNftMetadata(nftAddress, tokenId)
    provider = null;
    nftAddress = providerOrAddress;
    tokenId = nftAddressOrTokenId;
  } else {
    provider = providerOrAddress;
    nftAddress = nftAddressOrTokenId;
    tokenId = maybeTokenId;
  }

  const cached = getCachedMetadata(nftAddress, tokenId);
  if (cached && (cached.name || cached.image)) {
    return cached;
  }

  if (!nftAddress || !ethers.isAddress(nftAddress)) {
    return cached || null;
  }

  try {
    const rpcProvider = provider || (typeof window !== 'undefined' && window.ethereum ? new ethers.BrowserProvider(window.ethereum) : null);
    if (!rpcProvider) return cached || null;

    const nft = new ethers.Contract(nftAddress, ERC721_ABI, rpcProvider);
    const uri = await nft.tokenURI(BigInt(tokenId));
    if (!uri) return cached || null;

    let resolved = null;

    if (uri.startsWith('data:application/json')) {
      const commaIdx = uri.indexOf(',');
      if (commaIdx !== -1) {
        const raw = uri.slice(commaIdx + 1);
        const meta = uri.includes(';base64,')
          ? JSON.parse(atob(raw))
          : JSON.parse(decodeURIComponent(raw));
        resolved = {
          name: meta.name || '',
          description: meta.description || '',
          image: meta.image || '',
          attributes: Array.isArray(meta.attributes) ? meta.attributes : [],
          tokenUri: uri,
        };
      }
    } else {
      const fetched = await fetchMetadataFromCandidates(uri);
      if (fetched) {
        resolved = { ...fetched, tokenUri: uri };
      }
    }

    if (resolved) {
      saveAuctionMetadata(nftAddress, tokenId, resolved);
      return resolved;
    }
  } catch {
    // Contract may not implement ERC721Metadata or token doesn't exist
  }

  return cached || null;
}

export async function uploadImageToIpfs(file) {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${UPLOAD_API_BASE}/upload/image`, {
    method: 'POST',
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not upload image to IPFS.');
  }
  return data; // { cid, ipfsUri, gatewayUrl }
}

export async function uploadMetadataToIpfs({ name, description, image, attributes }) {
  const res = await fetch(`${UPLOAD_API_BASE}/upload/metadata`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description, image, attributes }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not upload metadata to IPFS.');
  }
  return data; // { cid, tokenURI, gatewayUrl, metadata }
}
