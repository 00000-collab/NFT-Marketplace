import { ethers } from 'ethers';

export function truncateAddress(addr) {
  if (!addr) return '';
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function formatEth(wei) {
  try {
    return parseFloat(ethers.formatEther(BigInt(wei))).toFixed(4);
  } catch {
    return '0.0000';
  }
}

export function auctionStatus(auction) {
  if (!auction.active && auction.highestBidder === ethers.ZeroAddress) return 'Cancelled';
  if (!auction.active) return 'Ended';
  const now = Math.floor(Date.now() / 1000);
  if (now >= Number(auction.endTime)) return 'Ended';
  return 'Live';
}

export function timeLeft(endTime) {
  const now = Math.floor(Date.now() / 1000);
  const diff = Number(endTime) - now;
  if (diff <= 0) return { h: 0, m: 0, s: 0, total: 0 };
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  return { h, m, s, total: diff };
}

export function friendlyError(err) {
  const msg = err?.reason || err?.message || String(err);
  if (msg.includes('user rejected') || msg.includes('ACTION_REJECTED')) return 'You cancelled the transaction in your wallet.';
  if (msg.includes('insufficient funds')) return 'Not enough ETH in your wallet for this transaction.';
  if (msg.includes('Auction not active')) return 'This auction has already ended.';
  if (msg.includes('Auction ended') || msg.includes('Auction still running')) return 'This auction has already ended.';
  if (msg.includes('Below start price')) return 'Your bid needs to be at least the starting price.';
  if (msg.includes('Bid must be higher')) return 'Your bid must be higher than the current highest bid.';
  if (msg.includes('Not NFT owner')) return "You don't own this NFT.";
  if (msg.includes('Not approved')) return 'Please approve this NFT before listing it.';
  if (msg.includes('Seller cannot bid')) return "You can't bid on your own auction.";
  if (msg.includes('No balance')) return 'There is no ETH available to withdraw right now.';
  if (msg.includes('Bids already placed')) return "You can't cancel an auction after bids have been placed.";
  if (msg.includes('Not seller')) return 'Only the seller can do that.';
  if (msg.includes('nonce')) return 'Transaction nonce mismatch. Try resetting your MetaMask activity.';
  return msg.length > 120 ? msg.slice(0, 120) + '…' : msg;
}

export function etherscanLink(type, value, chainId = 11155111) {
  const base = chainId === 11155111 ? 'https://sepolia.etherscan.io' : 'https://etherscan.io';
  if (type === 'tx') return `${base}/tx/${value}`;
  if (type === 'address') return `${base}/address/${value}`;
  return base;
}

export function generateGradient(id) {
  const n = typeof id === 'number' ? id : parseInt(id, 10) || 0;
  const hue1 = (n * 137) % 360;
  const hue2 = (hue1 + 60) % 360;
  return `linear-gradient(135deg, hsl(${hue1},70%,55%), hsl(${hue2},80%,40%))`;
}
