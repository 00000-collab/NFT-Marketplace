import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ethers } from 'ethers';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Search, SlidersHorizontal, RefreshCw, Telescope, Plus,
  Sparkles, Gavel, ExternalLink, ShieldCheck, CheckCircle2,
} from 'lucide-react';
import { getReadOnlyContract, getReadOnlyProvider } from '../utils/contract';
import { NFT_CONTRACT_ADDRESS, MARKETPLACE_ADDRESS } from '../utils/constants';
import gavelNftAbi from '../abi/GavelNFT.json';
import { useWallet } from '../context/WalletContext';
import { auctionStatus, friendlyError, etherscanLink, truncateAddress } from '../utils/helpers';
import { getCachedMetadata, resolveNftMetadata } from '../utils/metadata';
import AuctionCard from '../components/AuctionCard';
import AuctionModal from '../components/AuctionModal';
import PlaceholderImage from '../components/PlaceholderImage';
import { CardSkeleton } from '../components/Skeleton';

const cardSt = {
  background: 'rgba(255,255,255,0.03)',
  border: '1px solid rgba(255,255,255,0.07)',
};
const inputSt = {
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.08)',
  color: '#e2e8f0',
};
const selectSt = {
  ...inputSt,
  cursor: 'pointer',
};

function CollectionNftCard({ token, onSelectAuction }) {
  const navigate = useNavigate();
  const wallet = useWallet();
  const isOwner = wallet.address && token.owner && wallet.address.toLowerCase() === token.owner.toLowerCase();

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
            address: token.contract,
            tokenId: String(token.tokenId),
          },
        },
      });
      if (wasAdded) toast.success(`NFT #${token.tokenId} added to MetaMask!`);
    } catch (err) {
      toast.error(friendlyError(err) || `Import token #${token.tokenId} in MetaMask manually.`);
    }
  };

  const handlePutOnAuction = () => {
    navigate(`/create?mode=existing&nftAddress=${encodeURIComponent(token.contract)}&tokenId=${encodeURIComponent(token.tokenId)}`);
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
          id={Number(token.tokenId) || 1}
          imageUrl={token.image}
          name={token.name}
          alt={token.name}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />

        {/* Status Badge */}
        {token.isOnAuction ? (
          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-500/30 text-purple-200 border border-purple-500/40 backdrop-blur-md">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse" />
            <span>On Auction #{token.auction?.id}</span>
          </div>
        ) : isOwner ? (
          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 backdrop-blur-md">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>Owned by You</span>
          </div>
        ) : (
          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800/80 text-slate-300 border border-slate-700 backdrop-blur-md">
            <span>In Wallet</span>
          </div>
        )}

        <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-lg text-xs font-mono font-bold bg-black/60 text-purple-300 border border-purple-500/30 backdrop-blur-md">
          #{token.tokenId}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
            <span className="truncate">Gavel Collectibles</span>
            <a
              href={etherscanLink('token', token.contract)}
              target="_blank"
              rel="noreferrer"
              className="hover:text-purple-300 inline-flex items-center gap-0.5 shrink-0"
              title="View on Sepolia Etherscan"
            >
              <span>{truncateAddress(token.contract)}</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>

          <h3 className="font-semibold text-white text-base truncate group-hover:text-purple-300 transition-colors">
            {token.name || `Token #${token.tokenId}`}
          </h3>

          <div className="mt-2 text-xs flex items-center justify-between">
            <span className="text-slate-500">Owner:</span>
            <span className="font-mono text-slate-300 truncate max-w-[140px]">
              {isOwner ? 'You' : truncateAddress(token.owner)}
            </span>
          </div>

          {token.isOnAuction && token.auction && (
            <div className="mt-2 p-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-xs flex items-center justify-between">
              <span className="text-purple-300">Highest Bid:</span>
              <span className="font-bold text-white font-mono">
                {ethers.formatEther(token.auction.highestBid > 0n ? token.auction.highestBid : token.auction.startPrice)} ETH
              </span>
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-white/5 space-y-2">
          {token.isOnAuction && token.auction ? (
            <button
              type="button"
              onClick={() => onSelectAuction(token.auction)}
              className="w-full py-2.5 rounded-xl font-semibold text-xs text-white cursor-pointer inline-flex items-center justify-center gap-2 transition-all duration-200 hover:brightness-110 shadow-lg shadow-purple-500/15"
              style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
            >
              <Gavel className="w-3.5 h-3.5" />
              <span>View Live Auction</span>
            </button>
          ) : isOwner ? (
            <button
              type="button"
              onClick={handlePutOnAuction}
              className="w-full py-2.5 rounded-xl font-semibold text-xs text-white cursor-pointer inline-flex items-center justify-center gap-2 transition-all duration-200 hover:brightness-110 shadow-lg shadow-purple-500/15"
              style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
            >
              <Gavel className="w-3.5 h-3.5" />
              <span>Put on Auction (Your Choice)</span>
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="w-full py-2 rounded-xl text-xs font-medium text-slate-500 bg-white/5 cursor-not-allowed text-center"
            >
              Not on Auction
            </button>
          )}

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

export default function Explore() {
  const wallet = useWallet();
  const [viewMode, setViewMode] = useState('auctions'); // 'auctions' | 'collection'
  const [auctions, setAuctions] = useState([]);
  const [collectionTokens, setCollectionTokens] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState(null);
  const [search, setSearch]     = useState('');
  const [sort, setSort]         = useState('newest');
  const [filter, setFilter]     = useState('all');
  const [selected, setSelected] = useState(null);

  const fetchExploreData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const provider = getReadOnlyProvider();
      const marketplace = getReadOnlyContract();
      const count = Number(await marketplace.auctionCount());

      // 1. Fetch auctions
      const allAuctions = [];
      const activeAuctionMap = new Map(); // tokenId -> auction

      for (let i = 1; i <= count; i++) {
        const a = await marketplace.getAuction(i);
        const obj = {
          id: i,
          seller: a.seller,
          nft: a.nft,
          tokenId: a.tokenId,
          startPrice: a.startPrice,
          highestBid: a.highestBid,
          highestBidder: a.highestBidder,
          endTime: a.endTime,
          active: a.active,
        };
        allAuctions.push(obj);
        if (a.active) {
          activeAuctionMap.set(String(a.tokenId), obj);
        }
      }
      setAuctions(allAuctions);

      // 2. Fetch full collection from GavelNFT
      if (NFT_CONTRACT_ADDRESS && ethers.isAddress(NFT_CONTRACT_ADDRESS)) {
        try {
          const nftContract = new ethers.Contract(NFT_CONTRACT_ADDRESS, gavelNftAbi.abi, provider);
          const totalMinted = Number(await nftContract.totalMinted().catch(() => 0));
          const tokens = [];
          for (let i = 1; i <= totalMinted; i++) {
            try {
              const owner = await nftContract.ownerOf(i);
              const meta = (await resolveNftMetadata(provider, NFT_CONTRACT_ADDRESS, i)) || getCachedMetadata(NFT_CONTRACT_ADDRESS, i);
              const activeAuc = activeAuctionMap.get(String(i)) || null;

              tokens.push({
                tokenId: i,
                contract: NFT_CONTRACT_ADDRESS,
                owner,
                isOnAuction: Boolean(activeAuc),
                auction: activeAuc,
                name: meta?.name || `Gavel Collectible #${i}`,
                description: meta?.description || '',
                image: meta?.image || '',
                attributes: meta?.attributes || [],
              });
            } catch {
              // Token may not exist
            }
          }
          setCollectionTokens(tokens);
        } catch (e) {
          console.warn('Could not load collection tokens:', e);
        }
      }
    } catch (e) {
      setError(e?.code === 'CONTRACT_NOT_DEPLOYED' ? 'Contract not deployed on Sepolia.' : friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchExploreData();
  }, [fetchExploreData]);

  useEffect(() => {
    fetchExploreData();
  }, [wallet.address, wallet.chainId, fetchExploreData]);

  const filteredAuctions = useMemo(() => {
    let arr = [...auctions];
    if (filter === 'live')  arr = arr.filter((a) => auctionStatus(a) === 'Live');
    if (filter === 'ended') arr = arr.filter((a) => auctionStatus(a) !== 'Live');
    if (search.trim()) {
      const q = search.toLowerCase();
      arr = arr.filter((a) => {
        const cached = a.metadata || getCachedMetadata(a.nft, a.tokenId);
        return (
          `auction #${a.id}`.includes(q) ||
          String(a.id).includes(q) ||
          String(a.tokenId).includes(q) ||
          a.seller.toLowerCase().includes(q) ||
          a.nft.toLowerCase().includes(q) ||
          (cached?.name && cached.name.toLowerCase().includes(q))
        );
      });
    }
    if (sort === 'newest')  arr.sort((a, b) => b.id - a.id);
    if (sort === 'oldest')  arr.sort((a, b) => a.id - b.id);
    if (sort === 'highest') arr.sort((a, b) => Number(b.highestBid - a.highestBid));
    if (sort === 'ending')  arr.sort((a, b) => Number(a.endTime) - Number(b.endTime));
    return arr;
  }, [auctions, filter, sort, search]);

  const filteredCollection = useMemo(() => {
    let arr = [...collectionTokens];
    if (search.trim()) {
      const q = search.toLowerCase();
      arr = arr.filter((t) => {
        return (
          String(t.tokenId).includes(q) ||
          (t.name && t.name.toLowerCase().includes(q)) ||
          (t.owner && t.owner.toLowerCase().includes(q)) ||
          (t.description && t.description.toLowerCase().includes(q))
        );
      });
    }
    if (sort === 'newest')  arr.sort((a, b) => b.tokenId - a.tokenId);
    if (sort === 'oldest')  arr.sort((a, b) => a.tokenId - b.tokenId);
    return arr;
  }, [collectionTokens, sort, search]);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header */}
      <div
        className="rounded-2xl p-6 md:p-8 relative overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, rgba(124,58,237,0.12), rgba(8,145,178,0.07))',
          border: '1px solid rgba(139,92,246,0.2)',
        }}
      >
        <div
          className="absolute -top-10 -right-10 w-52 h-52 rounded-full blur-3xl pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.1), transparent)' }}
        />
        <Telescope className="w-8 h-8 text-purple-400 mb-3" />
        <h2 className="text-2xl font-bold text-white mb-1">Explore Marketplace</h2>
        <p className="text-slate-400 text-sm">
          Browse live & settled on-chain auctions, or discover the complete collection of minted NFTs on Sepolia.
        </p>

        {/* View Switcher: Auctions vs Collection */}
        <div
          className="flex gap-1 p-1 rounded-xl w-fit mt-5"
          style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.09)' }}
        >
          <button
            type="button"
            onClick={() => setViewMode('auctions')}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-all"
            style={
              viewMode === 'auctions'
                ? { background: 'linear-gradient(135deg, #7c3aed, #0891b2)', color: 'white' }
                : { color: '#94a3b8' }
            }
          >
            <Gavel className="w-3.5 h-3.5" />
            <span>Auctions ({auctions.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('collection')}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-all"
            style={
              viewMode === 'collection'
                ? { background: 'linear-gradient(135deg, #7c3aed, #0891b2)', color: 'white' }
                : { color: '#94a3b8' }
            }
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>All Minted NFTs ({collectionTokens.length})</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder={
              viewMode === 'auctions'
                ? 'Search by ID, seller, NFT contract…'
                : 'Search by token ID, name, owner…'
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none focus:border-purple-500 transition-colors placeholder-slate-500"
            style={inputSt}
          />
        </div>

        {viewMode === 'auctions' && (
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="px-4 py-2.5 text-sm rounded-xl focus:outline-none focus:border-purple-500 transition-colors"
            style={selectSt}
          >
            <option value="all">All Statuses</option>
            <option value="live">Live Only</option>
            <option value="ended">Ended / Cancelled</option>
          </select>
        )}

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="px-4 py-2.5 text-sm rounded-xl focus:outline-none focus:border-purple-500 transition-colors"
          style={selectSt}
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          {viewMode === 'auctions' && (
            <>
              <option value="ending">Ending Soon</option>
              <option value="highest">Highest Bid</option>
            </>
          )}
        </select>

        <button
          onClick={fetchExploreData}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm rounded-xl cursor-pointer transition-colors text-slate-300 hover:text-white"
          style={inputSt}
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div
          className="px-4 py-3 rounded-2xl flex items-center justify-between"
          style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5' }}
        >
          <p className="text-sm">{error}</p>
          <button onClick={fetchExploreData} className="bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded-lg text-xs cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
          {Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}
        </div>
      ) : viewMode === 'auctions' ? (
        filteredAuctions.length === 0 ? (
          <div className="rounded-2xl p-12 text-center" style={cardSt}>
            <SlidersHorizontal className="w-10 h-10 text-slate-600 mx-auto mb-4" />
            <h4 className="text-sm font-semibold text-white mb-1">
              {search || filter !== 'all' ? 'No matching auctions' : 'No auctions yet'}
            </h4>
            <p className="text-xs text-slate-400 mb-6">
              {search || filter !== 'all'
                ? 'Try clearing your search or switching filters.'
                : 'No auctions yet. Be the first to list one.'}
            </p>
            {!search && filter === 'all' && (
              <Link
                to="/create"
                className="inline-flex items-center gap-2 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition-all duration-200 hover:brightness-110"
                style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>List an NFT</span>
              </Link>
            )}
          </div>
        ) : (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
            {filteredAuctions.map((a, i) => (
              <AuctionCard key={a.id} auction={a} index={i} onClick={setSelected} />
            ))}
          </div>
        )
      ) : (
        /* Collection View */
        filteredCollection.length === 0 ? (
          <div className="rounded-2xl p-12 text-center" style={cardSt}>
            <Sparkles className="w-10 h-10 text-purple-400/60 mx-auto mb-4" />
            <h4 className="text-sm font-semibold text-white mb-1">
              {search ? 'No matching NFTs' : 'No NFTs minted yet'}
            </h4>
            <p className="text-xs text-slate-400 mb-6">
              {search ? 'Try clearing your search term.' : 'Be the first to mint an NFT into the collection.'}
            </p>
            <Link
              to="/create"
              className="inline-flex items-center gap-2 text-white font-semibold text-xs px-5 py-2.5 rounded-xl transition-all duration-200 hover:brightness-110"
              style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Mint an NFT</span>
            </Link>
          </div>
        ) : (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))' }}>
            {filteredCollection.map((token) => (
              <CollectionNftCard
                key={`${token.contract}-${token.tokenId}`}
                token={token}
                onSelectAuction={setSelected}
              />
            ))}
          </div>
        )
      )}

      <AnimatePresence>
        {selected && (
          <AuctionModal
            auction={selected}
            onClose={() => setSelected(null)}
            onRefresh={fetchExploreData}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
