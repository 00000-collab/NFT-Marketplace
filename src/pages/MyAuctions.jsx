import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ethers } from 'ethers';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Tag, Gem, Trophy, RefreshCw, Plus, ArrowRight,
  Sparkles, ExternalLink, Gavel, Layers, Wallet,
} from 'lucide-react';
import { initContract } from '../utils/contract';
import { NFT_CONTRACT_ADDRESS } from '../utils/constants';
import gavelNftAbi from '../abi/GavelNFT.json';
import { auctionStatus, friendlyError, etherscanLink, truncateAddress } from '../utils/helpers';
import { resolveNftMetadata, getCachedMetadata } from '../utils/metadata';
import { useWallet } from '../context/WalletContext';
import AuctionCard from '../components/AuctionCard';
import AuctionModal from '../components/AuctionModal';
import PlaceholderImage from '../components/PlaceholderImage';
import { CardSkeleton } from '../components/Skeleton';
import NetworkGuard from '../components/NetworkGuard';

const cardSt = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' };

function WalletNftCard({ nft }) {
  const navigate = useNavigate();

  const handleAddToMetaMask = async () => {
    if (!window.ethereum) {
      toast.error('MetaMask extension not found.');
      return;
    }
    try {
      const wasAdded = await window.ethereum.request({
        method: 'wallet_watchAsset',
        params: {
          type: 'ERC721',
          options: {
            address: nft.contract,
            tokenId: String(nft.tokenId),
          },
        },
      });
      if (wasAdded) toast.success(`NFT #${nft.tokenId} added to MetaMask!`);
    } catch (err) {
      toast.error(friendlyError(err) || `Import token #${nft.tokenId} in MetaMask manually.`);
    }
  };

  const handlePutOnAuction = () => {
    navigate(`/create?mode=existing&nftAddress=${encodeURIComponent(nft.contract)}&tokenId=${encodeURIComponent(nft.tokenId)}`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="group rounded-2xl overflow-hidden flex flex-col transition-all duration-300 hover:border-purple-500/40 hover:-translate-y-1"
      style={cardSt}
    >
      <div className="relative aspect-square overflow-hidden bg-slate-900/50">
        <PlaceholderImage
          id={Number(nft.tokenId) || 1}
          imageUrl={nft.image}
          name={nft.name}
          alt={nft.name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 backdrop-blur-md">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span>In Wallet</span>
        </div>
        <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-lg text-xs font-mono font-bold bg-black/60 text-purple-300 border border-purple-500/30 backdrop-blur-md">
          #{nft.tokenId}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
            <span className="truncate">Gavel Collectibles</span>
            <a
              href={etherscanLink('token', nft.contract)}
              target="_blank"
              rel="noreferrer"
              className="hover:text-purple-300 inline-flex items-center gap-0.5 shrink-0"
              title="View on Sepolia Etherscan"
            >
              <span>{truncateAddress(nft.contract)}</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
          <h3 className="font-semibold text-white text-base truncate group-hover:text-purple-300 transition-colors">
            {nft.name || `Token #${nft.tokenId}`}
          </h3>
          {nft.description && (
            <p className="text-xs text-slate-400 line-clamp-2 mt-1 leading-relaxed">
              {nft.description}
            </p>
          )}
        </div>

        <div className="pt-2 border-t border-white/5 space-y-2">
          {/* Action button 1: Put on Auction */}
          <button
            type="button"
            onClick={handlePutOnAuction}
            className="w-full py-2.5 rounded-xl font-semibold text-xs text-white cursor-pointer inline-flex items-center justify-center gap-2 transition-all duration-200 hover:brightness-110 shadow-lg shadow-purple-500/15"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
          >
            <Gavel className="w-3.5 h-3.5" />
            <span>Put on Auction (Your Choice)</span>
          </button>

          {/* Action button 2: Add to MetaMask */}
          <button
            type="button"
            onClick={handleAddToMetaMask}
            className="w-full py-2 rounded-xl text-xs font-medium cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors text-amber-300 hover:text-amber-200"
            style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)' }}
          >
            <span>🦊 Add to MetaMask</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
}

export default function MyAuctions() {
  const wallet = useWallet();
  const [tab, setTab]           = useState('nfts'); // 'nfts' | 'created' | 'bids' | 'won'
  const [walletNfts, setWalletNfts] = useState([]);
  const [auctions, setAuctions] = useState({ created: [], bids: [], won: [] });
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState(null);
  const [selected, setSelected] = useState(null);

  const fetchData = useCallback(async () => {
    if (!wallet.signer || !wallet.provider) return;
    setLoading(true);
    setError(null);
    try {
      const { contract, signer, provider } = await initContract({ signer: wallet.signer, provider: wallet.provider });
      const userAddress = (await signer.getAddress()).toLowerCase();

      // 1. Fetch auctions
      const count = Number(await contract.auctionCount());
      const biddedIds = new Set();
      try {
        const logs = await contract.queryFilter(contract.filters.NewBid(), -50000);
        for (const l of logs) {
          if (l.args.bidder.toLowerCase() === userAddress) biddedIds.add(Number(l.args.auctionId));
        }
      } catch { /* fallback to highestBidder */ }

      const created = [], bids = [], won = [];
      for (let i = 1; i <= count; i++) {
        const a = await contract.getAuction(i);
        const obj = {
          id: i, seller: a.seller, nft: a.nft, tokenId: a.tokenId,
          startPrice: a.startPrice, highestBid: a.highestBid,
          highestBidder: a.highestBidder, endTime: a.endTime, active: a.active,
        };

        if (a.seller.toLowerCase() === userAddress) created.push(obj);
        const isHighest = a.highestBidder.toLowerCase() === userAddress;
        if (isHighest || biddedIds.has(i)) bids.push(obj);
        if (isHighest && auctionStatus(obj) === 'Ended') won.push(obj);
      }
      setAuctions({ created: created.reverse(), bids: bids.reverse(), won: won.reverse() });

      // 2. Fetch NFTs owned directly in wallet from GavelNFT
      const userNfts = [];
      if (NFT_CONTRACT_ADDRESS && ethers.isAddress(NFT_CONTRACT_ADDRESS)) {
        try {
          const nftContract = new ethers.Contract(NFT_CONTRACT_ADDRESS, gavelNftAbi.abi, provider);
          const total = Number(await nftContract.totalMinted().catch(() => 0));
          for (let i = 1; i <= total; i++) {
            try {
              const owner = await nftContract.ownerOf(i);
              if (owner.toLowerCase() === userAddress) {
                const uri = await nftContract.tokenURI(i).catch(() => '');
                const meta = (await resolveNftMetadata(provider, NFT_CONTRACT_ADDRESS, i)) || getCachedMetadata(NFT_CONTRACT_ADDRESS, i);
                userNfts.push({
                  tokenId: i,
                  contract: NFT_CONTRACT_ADDRESS,
                  name: meta?.name || `Gavel Collectible #${i}`,
                  description: meta?.description || '',
                  image: meta?.image || '',
                  attributes: meta?.attributes || [],
                  tokenUri: uri,
                });
              }
            } catch {
              // Token may not exist
            }
          }
        } catch (e) {
          console.warn('Could not query wallet NFTs:', e);
        }
      }
      setWalletNfts(userNfts);
    } catch (e) {
      setError(
        e?.code === 'CONTRACT_NOT_DEPLOYED' || e?.message?.includes('could not decode')
          ? 'Contract not deployed on this network'
          : friendlyError(e)
      );
    } finally {
      setLoading(false);
    }
  }, [wallet.signer, wallet.provider]);

  useEffect(() => {
    fetchData();
  }, [fetchData, wallet.address, wallet.chainId]);

  const tabs = [
    { key: 'nfts',    label: 'My NFTs (In Wallet)', icon: Sparkles, count: walletNfts.length },
    { key: 'created', label: 'Created Auctions',     icon: Tag,      count: auctions.created.length },
    { key: 'bids',    label: 'My Bids',             icon: Gem,      count: auctions.bids.length },
    { key: 'won',     label: 'Won',                 icon: Trophy,   count: auctions.won.length },
  ];

  const emptyMessages = {
    nfts: {
      title: 'No NFTs in your wallet yet',
      msg: 'You have not minted any NFTs to your wallet yet. You can mint an NFT directly without starting an auction, or put one on auction whenever you choose.',
      cta: { to: '/create', label: 'Mint an NFT', icon: Plus },
    },
    created: {
      title: 'No auctions listed',
      msg: "You haven't listed any NFTs for auction yet. Select an NFT from your wallet to start a timed auction.",
      cta: { to: '/create', label: 'List an Auction', icon: Plus },
    },
    bids: {
      title: 'No bids yet',
      msg: 'Browse live auctions and place your first bid.',
      cta: { to: '/explore', label: 'Explore Auctions', icon: ArrowRight },
    },
    won: {
      title: 'No wins yet',
      msg: 'Auctions you win will show up here once they settle.',
      cta: { to: '/explore', label: 'Explore Auctions', icon: ArrowRight },
    },
  };

  return (
    <NetworkGuard>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">My NFTs & Auctions</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Manage your minted NFTs in your wallet, view active bids, and launch auctions at your choice.
            </p>
          </div>
          <button
            onClick={fetchData}
            className="inline-flex items-center gap-1.5 text-sm text-purple-400 hover:text-purple-300 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 p-1 rounded-2xl w-fit" style={cardSt}>
          {tabs.map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer"
              style={
                tab === key
                  ? { background: 'linear-gradient(135deg, #7c3aed, #0891b2)', color: 'white' }
                  : { color: '#94a3b8', background: 'transparent' }
              }
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
              <span
                className="text-[11px] px-1.5 py-0.5 rounded-md tabular-nums font-semibold"
                style={
                  tab === key
                    ? { background: 'rgba(255,255,255,0.2)', color: 'white' }
                    : { background: 'rgba(255,255,255,0.06)', color: '#64748b' }
                }
              >
                {count}
              </span>
            </button>
          ))}
        </div>

        {error && (
          <div
            className="px-4 py-3 rounded-2xl flex items-center justify-between"
            style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5' }}
          >
            <p className="text-sm">{error}</p>
            <button onClick={fetchData} className="bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded-lg text-xs cursor-pointer">
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
            {Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}
          </div>
        ) : tab === 'nfts' ? (
          walletNfts.length === 0 ? (
            <div className="rounded-2xl p-12 text-center" style={cardSt}>
              <Sparkles className="w-10 h-10 text-purple-400/60 mx-auto mb-4" />
              <h4 className="text-sm font-semibold text-white mb-1">{emptyMessages.nfts.title}</h4>
              <p className="text-xs text-slate-400 mb-6 max-w-sm mx-auto leading-relaxed">{emptyMessages.nfts.msg}</p>
              <Link
                to="/create"
                className="inline-flex items-center gap-2 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition-all duration-200 hover:brightness-110"
                style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{emptyMessages.nfts.cta.label}</span>
              </Link>
            </div>
          ) : (
            <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))' }}>
              {walletNfts.map((nft) => (
                <WalletNftCard key={`${nft.contract}-${nft.tokenId}`} nft={nft} />
              ))}
            </div>
          )
        ) : (auctions[tab] || []).length === 0 ? (
          <div className="rounded-2xl p-12 text-center" style={cardSt}>
            {React.createElement(tabs.find((t) => t.key === tab).icon, { className: 'w-10 h-10 text-slate-600 mx-auto mb-4' })}
            <h4 className="text-sm font-semibold text-white mb-1">{emptyMessages[tab].title}</h4>
            <p className="text-xs text-slate-400 mb-6 max-w-xs mx-auto leading-relaxed">{emptyMessages[tab].msg}</p>
            <Link
              to={emptyMessages[tab].cta.to}
              className="inline-flex items-center gap-2 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition-all duration-200 hover:brightness-110"
              style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
            >
              {React.createElement(emptyMessages[tab].cta.icon, { className: 'w-3.5 h-3.5' })}
              <span>{emptyMessages[tab].cta.label}</span>
            </Link>
          </div>
        ) : (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
            {(auctions[tab] || []).map((a, i) => (
              <AuctionCard key={a.id} auction={a} index={i} onClick={setSelected} />
            ))}
          </div>
        )}

        <AnimatePresence>
          {selected && <AuctionModal auction={selected} onClose={() => setSelected(null)} onRefresh={fetchData} />}
        </AnimatePresence>
      </motion.div>
    </NetworkGuard>
  );
}
