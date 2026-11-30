import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { ethers } from 'ethers';
import { motion } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Check, ImagePlus, X, AlertCircle, CheckCircle2,
  ExternalLink, Plus, Trash2, RotateCcw, Sparkles, Layers,
  Code, Eye, CheckCircle, FileCheck, Compass, Gavel,
} from 'lucide-react';
import { initContract, getReadOnlyProvider } from '../utils/contract';
import { NFT_CONTRACT_ADDRESS } from '../utils/constants';
import { friendlyError, etherscanLink, truncateAddress } from '../utils/helpers';
import {
  ERC721_ABI, saveAuctionMetadata, resolveNftMetadata,
  uploadImageToIpfs, uploadMetadataToIpfs,
} from '../utils/metadata';
import gavelNftAbi from '../abi/GavelNFT.json';
import NetworkGuard from '../components/NetworkGuard';
import PlaceholderImage from '../components/PlaceholderImage';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const ALLOWED_EXTENSIONS = /\.(png|jpe?g|webp|gif)$/i;

const DURATION_OPTIONS = [
  { label: '15 Minutes', value: '900' },
  { label: '1 Hour',     value: '3600' },
  { label: '6 Hours',    value: '21600' },
  { label: '12 Hours',   value: '43200' },
  { label: '1 Day',      value: '86400' },
  { label: '3 Days',     value: '259200' },
  { label: '7 Days',     value: '604800' },
];

const MINT_AUCTION_STEPS = [
  { key: 'ipfs',     label: '1. IPFS Metadata', num: 1 },
  { key: 'mint',     label: '2. Mint NFT',      num: 2 },
  { key: 'approve',  label: '3. Approve',       num: 3 },
  { key: 'create',   label: '4. List Auction',  num: 4 },
];

const MINT_ONLY_STEPS = [
  { key: 'ipfs',     label: '1. IPFS Metadata', num: 1 },
  { key: 'mint',     label: '2. Mint to Wallet', num: 2 },
];

const EXISTING_STEPS = [
  { key: 'approve',  label: '1. Approve',       num: 1 },
  { key: 'create',   label: '2. List Auction',  num: 2 },
];

const inputSt = (err) => ({
  background: 'rgba(255,255,255,0.04)',
  border: `1px solid ${err ? 'rgba(239,68,68,0.6)' : 'rgba(255,255,255,0.09)'}`,
  color: '#e2e8f0',
  outline: 'none',
  transition: 'border-color 0.15s',
});

function Stepper({ steps, activeKey, completedKeys, failedKey }) {
  return (
    <div className="flex items-center">
      {steps.map((s, idx) => {
        const isDone = completedKeys.includes(s.key);
        const isFailed = failedKey === s.key;
        const isActive = activeKey === s.key && !isFailed;
        return (
          <React.Fragment key={s.key}>
            <div className="flex flex-col items-center gap-1.5 flex-1 min-w-0">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs border-2 transition-all duration-300 ${
                  isDone
                    ? 'border-emerald-500 text-white'
                    : isFailed
                    ? 'border-red-500 text-red-300'
                    : isActive
                    ? 'border-purple-500 text-white ring-4 ring-purple-500/20'
                    : 'border-slate-700 text-slate-600'
                }`}
                style={
                  isDone
                    ? { background: 'linear-gradient(135deg, #059669, #06b6d4)' }
                    : isFailed
                    ? { background: 'rgba(239,68,68,0.18)' }
                    : isActive
                    ? { background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }
                    : { background: 'rgba(255,255,255,0.03)' }
                }
              >
                {isDone ? <Check className="w-4 h-4" /> : isFailed ? '!' : s.num}
              </div>
              <span
                className={`text-[11px] font-medium text-center truncate max-w-full px-1 ${
                  isDone
                    ? 'text-emerald-400'
                    : isFailed
                    ? 'text-red-400'
                    : isActive
                    ? 'text-purple-300'
                    : 'text-slate-500'
                }`}
              >
                {s.label}
              </span>
            </div>
            {idx < steps.length - 1 && (
              <div
                className="flex-1 h-px mb-5 transition-colors duration-500"
                style={{
                  background: isDone ? 'rgba(16,185,129,0.5)' : 'rgba(255,255,255,0.06)',
                }}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

function ImageUploadZone({
  preview,
  ipfsUri,
  uploadingIpfs,
  fileError,
  onFileSelect,
  onClear,
  disabled,
}) {
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef(null);

  const handleFile = (file) => {
    if (!file) return;
    if (!ALLOWED_MIME_TYPES.has(file.type) || !ALLOWED_EXTENSIONS.test(file.name)) {
      onFileSelect(null, '', 'Only PNG, JPG, WEBP, or GIF images are supported.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      onFileSelect(null, '', 'Image must be 10 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => onFileSelect(file, String(reader.result || ''), '');
    reader.readAsDataURL(file);
  };

  if (preview) {
    return (
      <div className="space-y-2">
        <div className="relative rounded-xl overflow-hidden" style={{ border: '1px solid rgba(139,92,246,0.4)' }}>
          <img src={preview} alt="NFT preview" className="w-full h-44 object-cover" />
          {!disabled && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Remove image"
              className="absolute top-2 right-2 w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
              style={{ background: 'rgba(5,5,10,0.85)', border: '1px solid rgba(255,255,255,0.12)', color: '#e2e8f0' }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
          {uploadingIpfs && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center gap-2 text-xs text-white">
              <span className="w-4 h-4 border-2 border-white/30 border-t-purple-400 rounded-full animate-spin" />
              <span>Pinning image to IPFS…</span>
            </div>
          )}
        </div>

        {ipfsUri && (
          <div
            className="flex items-center justify-between text-[11px] px-3 py-2 rounded-xl"
            style={{ background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)' }}
          >
            <div className="flex items-center gap-1.5 truncate text-emerald-400">
              <CheckCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono truncate">{ipfsUri}</span>
            </div>
            <a
              href={`/ipfs/${ipfsUri.replace('ipfs://', '')}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-emerald-300 hover:underline shrink-0 ml-2"
            >
              <span>View IPFS</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) handleFile(e.dataTransfer.files?.[0]);
        }}
        onClick={() => !disabled && fileRef.current?.click()}
        className={`rounded-xl flex flex-col items-center justify-center gap-2 py-8 transition-all select-none ${
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
        }`}
        style={{
          border: `1px dashed ${fileError ? 'rgba(239,68,68,0.7)' : dragging ? 'rgba(139,92,246,0.8)' : 'rgba(255,255,255,0.14)'}`,
          background: dragging ? 'rgba(124,58,237,0.08)' : 'rgba(255,255,255,0.02)',
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          disabled={disabled}
          onClick={(e) => { e.target.value = ''; }}
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <ImagePlus className="w-6 h-6 text-purple-400" />
        <p className="text-xs text-slate-300 text-center px-3">
          Drop your artwork here or <span className="text-purple-400 font-semibold">browse</span>
        </p>
        <p className="text-[11px] text-slate-500">Auto-pinned to IPFS · PNG, JPG, WEBP, GIF (Max 10 MB)</p>
      </div>
      {fileError && (
        <p className="text-xs text-red-400 flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{fileError}</span>
        </p>
      )}
    </div>
  );
}

function Field({ label, error, required, children }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-400 mb-1.5">
        {label}{required && <span className="text-purple-400 ml-0.5">*</span>}
      </label>
      {children}
      {error && (
        <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

export default function CreateAuction() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState('mint'); // 'mint' | 'existing'
  const [auctionChoice, setAuctionChoice] = useState('auction'); // 'auction' | 'mint_only'

  const [form, setForm] = useState({
    name: '',
    description: '',
    nftAddress: '',
    tokenId: '',
    startPrice: '',
    duration: '3600',
  });
  const [attributes, setAttributes] = useState([]);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [uploadingIpfs, setUploadingIpfs] = useState(false);
  const [fileError, setFileError] = useState('');
  const [existingMeta, setExistingMeta] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [errors, setErrors] = useState({});
  const [walletOwnedTokens, setWalletOwnedTokens] = useState([]);

  // Collection details loaded on-chain
  const [collectionInfo, setCollectionInfo] = useState({
    name: 'Gavel Collectibles',
    symbol: 'GAVEL',
    nextId: '1',
    loaded: false,
  });

  // Preview tab: 'card' or 'json'
  const [previewTab, setPreviewTab] = useState('card');

  // Progress & resumable step state
  const [activeStep, setActiveStep] = useState('');
  const [completedSteps, setCompletedSteps] = useState([]);
  const [failedStep, setFailedStep] = useState('');
  const [stepError, setStepError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  // Saved artifacts so retries never re-upload or re-mint
  const [artifacts, setArtifacts] = useState({
    imageIpfsUri: '',
    tokenUri: '',
    mintedTokenId: '',
    mintTxHash: '',
    approveTxHash: '',
    createTxHash: '',
    auctionId: null,
  });

  // Load collection metadata and next tokenId
  useEffect(() => {
    let cancelled = false;
    async function loadCollection() {
      if (!NFT_CONTRACT_ADDRESS || !ethers.isAddress(NFT_CONTRACT_ADDRESS)) return;
      try {
        const provider = getReadOnlyProvider();
        const contract = new ethers.Contract(NFT_CONTRACT_ADDRESS, gavelNftAbi.abi, provider);
        const [cName, cSymbol, total] = await Promise.all([
          contract.name().catch(() => 'Gavel Collectibles'),
          contract.symbol().catch(() => 'GAVEL'),
          contract.totalMinted().catch(() => 0n),
        ]);
        if (!cancelled) {
          const nextId = (Number(total) + 1).toString();
          setCollectionInfo({
            name: cName,
            symbol: cSymbol,
            nextId,
            loaded: true,
          });
        }
      } catch { /* ignore */ }
    }
    loadCollection();
    return () => { cancelled = true; };
  }, [confirmed]);

  const update = (k, v) => {
    setForm((p) => ({ ...p, [k]: v }));
    setErrors((p) => ({ ...p, [k]: undefined }));
  };

  const addAttribute = () => setAttributes((prev) => [...prev, { trait_type: '', value: '' }]);
  const updateAttribute = (idx, field, val) => {
    setAttributes((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row)));
  };
  const removeAttribute = (idx) => setAttributes((prev) => prev.filter((_, i) => i !== idx));

  // Handle image file selection & auto IPFS upload
  const handleFileSelect = async (file, preview, err) => {
    setImageFile(file);
    setImagePreview(preview);
    setFileError(err);

    if (!file || err) {
      setArtifacts((prev) => ({ ...prev, imageIpfsUri: '' }));
      return;
    }

    // Auto-fill Name if blank from filename
    if (!form.name.trim() && file.name) {
      const suggestedName = file.name
        .replace(/\.[^/.]+$/, '')
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      update('name', suggestedName);
    }

    // Auto-upload image to IPFS
    setUploadingIpfs(true);
    try {
      const res = await uploadImageToIpfs(file);
      setArtifacts((prev) => ({ ...prev, imageIpfsUri: res.ipfsUri }));
      toast.success('Artwork pinned to IPFS!', { id: 'ipfs-img', duration: 2500 });
    } catch (uploadErr) {
      console.warn('Background IPFS upload:', uploadErr.message);
    } finally {
      setUploadingIpfs(false);
    }
  };

  const tryAutoFetch = useCallback(async (addr, tid) => {
    if (!ethers.isAddress(addr) || tid === '') return;
    setFetching(true);
    try {
      const meta = await resolveNftMetadata(getReadOnlyProvider(), addr, tid);
      if (meta) {
        setExistingMeta(meta);
        setForm((p) => ({
          ...p,
          name: meta.name || p.name,
          description: meta.description || p.description,
        }));
        toast.success('Loaded NFT metadata', { duration: 2200 });
      } else {
        setExistingMeta(null);
      }
    } catch {
      setExistingMeta(null);
    } finally {
      setFetching(false);
    }
  }, []);

  // Handle URL query parameters: e.g. /create?mode=existing&tokenId=3&nftAddress=0x...
  useEffect(() => {
    const paramMode = searchParams.get('mode');
    const paramAddr = searchParams.get('nftAddress') || searchParams.get('address');
    const paramTokenId = searchParams.get('tokenId');

    if (paramMode === 'existing' || (paramAddr && paramTokenId)) {
      setMode('existing');
      const targetAddr = paramAddr || NFT_CONTRACT_ADDRESS;
      setForm((p) => ({
        ...p,
        nftAddress: targetAddr,
        tokenId: paramTokenId || p.tokenId,
      }));
      if (targetAddr && paramTokenId) {
        tryAutoFetch(targetAddr, paramTokenId);
      }
    }
  }, [searchParams, tryAutoFetch]);

  // Load user's minted tokens from GavelNFT for quick selection in Existing NFT mode
  useEffect(() => {
    let active = true;
    async function loadWalletTokens() {
      if (!window.ethereum || !NFT_CONTRACT_ADDRESS || !ethers.isAddress(NFT_CONTRACT_ADDRESS)) return;
      try {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner().catch(() => null);
        if (!signer) return;
        const userAddr = (await signer.getAddress()).toLowerCase();
        const contract = new ethers.Contract(NFT_CONTRACT_ADDRESS, gavelNftAbi.abi, provider);
        const total = Number(await contract.totalMinted().catch(() => 0));
        const tokens = [];
        for (let i = 1; i <= total; i++) {
          try {
            const owner = await contract.ownerOf(i);
            if (owner.toLowerCase() === userAddr) {
              const meta = (await resolveNftMetadata(provider, NFT_CONTRACT_ADDRESS, i)) || getCachedMetadata(NFT_CONTRACT_ADDRESS, i);
              tokens.push({
                tokenId: String(i),
                contract: NFT_CONTRACT_ADDRESS,
                name: meta?.name || `Gavel NFT #${i}`,
                image: meta?.image || '',
              });
            }
          } catch { /* skip */ }
        }
        if (active) setWalletOwnedTokens(tokens);
      } catch { /* ignore */ }
    }
    loadWalletTokens();
    return () => { active = false; };
  }, [confirmed]);

  const handleAddressChange = (v) => {
    update('nftAddress', v);
    if (ethers.isAddress(v.trim()) && form.tokenId !== '') {
      tryAutoFetch(v.trim(), form.tokenId.trim());
    }
  };

  const handleTokenIdChange = (v) => {
    update('tokenId', v);
    if (ethers.isAddress(form.nftAddress.trim()) && v.trim() !== '') {
      tryAutoFetch(form.nftAddress.trim(), v.trim());
    }
  };

  const validate = () => {
    const e = {};
    if (mode === 'mint') {
      if (!NFT_CONTRACT_ADDRESS || !ethers.isAddress(NFT_CONTRACT_ADDRESS)) {
        e.contract = 'NFT collection address is not configured in .env (VITE_NFT_CONTRACT_ADDRESS).';
      }
      if (!imageFile && !artifacts.imageIpfsUri) {
        setFileError('Please upload an image for your NFT.');
      }
      if (!form.name.trim()) {
        e.name = 'Give your NFT a name.';
      }
      if (auctionChoice === 'auction') {
        if (!form.startPrice || Number.isNaN(Number(form.startPrice)) || Number(form.startPrice) <= 0) {
          e.startPrice = 'Starting price must be greater than 0 ETH.';
        }
        if (!form.duration || parseInt(form.duration, 10) <= 0) {
          e.duration = 'Pick an auction duration.';
        }
      }
    } else {
      // Existing NFT auction mode
      if (!form.nftAddress || !ethers.isAddress(form.nftAddress.trim())) {
        e.nftAddress = 'Enter a valid ERC-721 contract address.';
      }
      if (form.tokenId === '' || Number.isNaN(Number(form.tokenId)) || Number(form.tokenId) < 0) {
        e.tokenId = 'Enter a valid token ID.';
      }
      if (!form.startPrice || Number.isNaN(Number(form.startPrice)) || Number(form.startPrice) <= 0) {
        e.startPrice = 'Starting price must be greater than 0 ETH.';
      }
      if (!form.duration || parseInt(form.duration, 10) <= 0) {
        e.duration = 'Pick an auction duration.';
      }
    }
    setErrors(e);
    const hasImage = mode === 'existing' || Boolean(imageFile || artifacts.imageIpfsUri);
    return Object.keys(e).length === 0 && hasImage;
  };

  const markDone = (key) => {
    setCompletedSteps((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const runFlow = async (startFromStep = null) => {
    if (!startFromStep && !validate()) return;

    setIsSubmitting(true);
    setFailedStep('');
    setStepError('');

    let currentStep = startFromStep || (mode === 'mint' ? 'ipfs' : 'approve');
    let nextArtifacts = { ...artifacts };

    try {
      const { contract, signer, address: marketplaceAddr } = await initContract();
      const userAddr = await signer.getAddress();

      // Step 1 (Mint mode): Upload image + metadata to IPFS
      if (mode === 'mint' && currentStep === 'ipfs') {
        setActiveStep('ipfs');
        let imageIpfsUri = nextArtifacts.imageIpfsUri;
        if (!imageIpfsUri) {
          toast.loading('Uploading image to IPFS…', { id: 'cf' });
          const imgRes = await uploadImageToIpfs(imageFile);
          imageIpfsUri = imgRes.ipfsUri;
          nextArtifacts = { ...nextArtifacts, imageIpfsUri };
          setArtifacts(nextArtifacts);
        }

        let tokenUri = nextArtifacts.tokenUri;
        if (!tokenUri) {
          toast.loading('Generating & pinning metadata JSON…', { id: 'cf' });
          const metaRes = await uploadMetadataToIpfs({
            name: form.name.trim(),
            description: form.description.trim(),
            image: imageIpfsUri,
            attributes,
          });
          tokenUri = metaRes.tokenURI;
          nextArtifacts = { ...nextArtifacts, tokenUri };
          setArtifacts(nextArtifacts);
        }

        markDone('ipfs');
        currentStep = 'mint';
      }

      const targetNftAddr = mode === 'mint' ? NFT_CONTRACT_ADDRESS : form.nftAddress.trim();

      // Step 2 (Mint mode): Mint NFT on GavelNFT
      if (mode === 'mint' && currentStep === 'mint') {
        setActiveStep('mint');
        if (!nextArtifacts.mintedTokenId) {
          toast.loading('Confirm NFT mint in MetaMask…', { id: 'cf' });
          const nftMintContract = new ethers.Contract(targetNftAddr, gavelNftAbi.abi, signer);
          const mintTx = await nftMintContract.mint(nextArtifacts.tokenUri);
          nextArtifacts = { ...nextArtifacts, mintTxHash: mintTx.hash };
          setArtifacts(nextArtifacts);

          toast.loading('Minting NFT on Sepolia…', { id: 'cf' });
          const receipt = await mintTx.wait();

          let mintedId = '';
          const transferIface = new ethers.Interface([
            'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)',
          ]);
          for (const log of receipt.logs || []) {
            if (log.address?.toLowerCase() !== targetNftAddr.toLowerCase()) continue;
            try {
              const parsed = transferIface.parseLog(log);
              if (parsed?.name === 'Transfer' && parsed.args.from === ethers.ZeroAddress) {
                mintedId = parsed.args.tokenId.toString();
                break;
              }
            } catch { /* ignore */ }
          }
          if (!mintedId) {
            try {
              const total = await nftMintContract.totalMinted();
              mintedId = total.toString();
            } catch {
              throw new Error('NFT minted, but token ID could not be determined.');
            }
          }
          nextArtifacts = { ...nextArtifacts, mintedTokenId: mintedId };
          setArtifacts(nextArtifacts);
          saveAuctionMetadata(targetNftAddr, mintedId, {
            name: form.name.trim(),
            description: form.description.trim(),
            image: nextArtifacts.imageIpfsUri,
            attributes: attributes.filter((a) => a.trait_type.trim() && a.value.trim()),
            tokenUri: nextArtifacts.tokenUri,
          });
        }
        markDone('mint');

        // IF USER CHOSE "MINT ONLY" (NO AUCTION), STOP HERE!
        if (mode === 'mint' && auctionChoice === 'mint_only') {
          setActiveStep('');
          setConfirmed(true);
          toast.success('NFT minted to your wallet on Sepolia!', { id: 'cf' });
          return;
        }

        currentStep = 'approve';
      }

      const tokenIdStr = mode === 'mint' ? nextArtifacts.mintedTokenId : form.tokenId.trim();
      const tokenIdBig = BigInt(tokenIdStr);

      // Step 3: Approve Marketplace
      if (currentStep === 'approve') {
        setActiveStep('approve');
        const nftContract = new ethers.Contract(targetNftAddr, ERC721_ABI, signer);
        const owner = await nftContract.ownerOf(tokenIdBig);
        if (owner.toLowerCase() !== userAddr.toLowerCase()) {
          throw new Error('You do not own this NFT.');
        }
        const [approvedAddr, approvedAll] = await Promise.all([
          nftContract.getApproved(tokenIdBig),
          nftContract.isApprovedForAll(userAddr, marketplaceAddr),
        ]);
        if (approvedAddr.toLowerCase() !== marketplaceAddr.toLowerCase() && !approvedAll) {
          toast.loading('Approve marketplace in MetaMask…', { id: 'cf' });
          const approveTx = await nftContract.approve(marketplaceAddr, tokenIdBig);
          nextArtifacts = { ...nextArtifacts, approveTxHash: approveTx.hash };
          setArtifacts(nextArtifacts);
          toast.loading('Waiting for approval confirmation…', { id: 'cf' });
          await approveTx.wait();
        }
        markDone('approve');
        currentStep = 'create';
      }

      // Step 4: Create Auction
      if (currentStep === 'create') {
        setActiveStep('create');
        toast.loading('Confirm auction listing in MetaMask…', { id: 'cf' });
        const tx = await contract.createAuction(
          targetNftAddr,
          tokenIdBig,
          ethers.parseEther(form.startPrice.trim()),
          BigInt(form.duration)
        );
        nextArtifacts = { ...nextArtifacts, createTxHash: tx.hash };
        setArtifacts(nextArtifacts);

        toast.loading('Creating auction on Sepolia…', { id: 'cf' });
        const receipt = await tx.wait();
        let createdId = null;
        for (const log of receipt.logs || []) {
          try {
            const parsed = contract.interface.parseLog(log);
            if (parsed?.name === 'AuctionCreated') {
              createdId = Number(parsed.args.auctionId);
              break;
            }
          } catch { /* skip */ }
        }
        nextArtifacts = { ...nextArtifacts, auctionId: createdId };
        setArtifacts(nextArtifacts);
        markDone('create');
      }

      setActiveStep('');
      setConfirmed(true);
      toast.success('NFT Auction is live on Sepolia!', { id: 'cf' });
    } catch (e) {
      const msg = friendlyError(e) || e?.message || 'Something went wrong.';
      setFailedStep(currentStep);
      setStepError(msg);
      toast.error(msg, { id: 'cf' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const reset = () => {
    setForm({ name: '', description: '', nftAddress: '', tokenId: '', startPrice: '', duration: '3600' });
    setAttributes([]);
    setImageFile(null);
    setImagePreview('');
    setFileError('');
    setExistingMeta(null);
    setErrors({});
    setActiveStep('');
    setCompletedSteps([]);
    setFailedStep('');
    setStepError('');
    setConfirmed(false);
    setArtifacts({
      imageIpfsUri: '',
      tokenUri: '',
      mintedTokenId: '',
      mintTxHash: '',
      approveTxHash: '',
      createTxHash: '',
      auctionId: null,
    });
  };

  const switchMode = (nextMode) => {
    if (isSubmitting) return;
    reset();
    setMode(nextMode);
  };

  // Stepper steps depends on whether user chose "mint_only" or "auction"
  const steps = mode === 'mint'
    ? (auctionChoice === 'mint_only' ? MINT_ONLY_STEPS : MINT_AUCTION_STEPS)
    : EXISTING_STEPS;

  const previewImage = mode === 'mint'
    ? (imagePreview || artifacts.imageIpfsUri)
    : (existingMeta?.image || '');
  const previewTokenId = mode === 'mint'
    ? (artifacts.mintedTokenId || collectionInfo.nextId || '1')
    : (form.tokenId || '?');
  const previewContract = mode === 'mint'
    ? (NFT_CONTRACT_ADDRESS || 'GavelNFT')
    : (form.nftAddress.trim() || '0x0000…0000');

  // Live generated metadata JSON representation
  const liveMetadataJson = useMemo(() => {
    return {
      name: form.name.trim() || 'Untitled NFT',
      description: form.description.trim() || 'No description provided.',
      image: artifacts.imageIpfsUri || (imagePreview ? 'ipfs://<pending_cid>' : 'ipfs://<image_cid>'),
      attributes: attributes
        .filter((a) => a.trait_type.trim() && a.value.trim())
        .map((a) => ({ trait_type: a.trait_type.trim(), value: a.value.trim() })),
    };
  }, [form.name, form.description, artifacts.imageIpfsUri, imagePreview, attributes]);

  const ic = (err) => ({
    ...inputSt(err),
    padding: '10px 14px',
    borderRadius: '12px',
    fontSize: '14px',
    width: '100%',
  });

  const txLinks = [
    artifacts.mintTxHash && { label: 'Mint Tx', hash: artifacts.mintTxHash },
    artifacts.approveTxHash && { label: 'Approve Tx', hash: artifacts.approveTxHash },
    artifacts.createTxHash && { label: 'Auction Tx', hash: artifacts.createTxHash },
  ].filter(Boolean);

  // Transition from "Mint Only" success to listing this minted token for auction
  const startAuctionForMinted = () => {
    const tid = artifacts.mintedTokenId;
    reset();
    setMode('existing');
    setForm((p) => ({ ...p, nftAddress: NFT_CONTRACT_ADDRESS, tokenId: tid }));
    tryAutoFetch(NFT_CONTRACT_ADDRESS, tid);
  };

  return (
    <NetworkGuard>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white">Create & List NFT</h2>
            <p className="text-sm text-slate-400 mt-1">
              Mint an NFT to your wallet or launch an on-chain auction on Sepolia.
            </p>
          </div>

          {/* Mode switch */}
          <div
            className="flex gap-1 p-1 rounded-xl w-fit"
            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}
          >
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => switchMode('mint')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
              style={
                mode === 'mint'
                  ? { background: 'linear-gradient(135deg, #7c3aed, #0891b2)', color: 'white' }
                  : { color: '#94a3b8' }
              }
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Mint New NFT</span>
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => switchMode('existing')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
              style={
                mode === 'existing'
                  ? { background: 'linear-gradient(135deg, #7c3aed, #0891b2)', color: 'white' }
                  : { color: '#94a3b8' }
              }
            >
              <Layers className="w-3.5 h-3.5" />
              <span>List Existing NFT</span>
            </button>
          </div>
        </div>

        {/* Collection Status Banner */}
        {mode === 'mint' && (
          <div
            className="p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs"
            style={{ background: 'rgba(124,58,237,0.08)', border: '1px solid rgba(139,92,246,0.2)' }}
          >
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-300">Collection:</span>
              <span className="font-semibold text-white">{collectionInfo.name}</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30 font-mono">
                {collectionInfo.symbol}
              </span>
            </div>
            <div className="flex items-center gap-4 text-slate-400 font-mono">
              <span>Next Token ID: <strong className="text-cyan-400">#{collectionInfo.nextId}</strong></span>
              <a
                href={etherscanLink('address', NFT_CONTRACT_ADDRESS)}
                target="_blank"
                rel="noreferrer"
                className="text-purple-300 hover:text-purple-200 inline-flex items-center gap-1"
              >
                <span>{truncateAddress(NFT_CONTRACT_ADDRESS)}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}

        {/* Stepper */}
        <div className="p-5 rounded-2xl" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
          <Stepper
            steps={steps}
            activeKey={activeStep}
            completedKeys={completedSteps}
            failedKey={failedStep}
          />
          {txLinks.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 mt-4 pt-3 border-t text-xs" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
              {txLinks.map((tx) => (
                <a
                  key={tx.hash}
                  href={etherscanLink('tx', tx.hash)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-purple-300 hover:text-purple-200 transition-colors"
                >
                  <span>{tx.label}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="grid lg:grid-cols-5 gap-6">
          {/* Form */}
          <div className="lg:col-span-3 p-6 rounded-2xl space-y-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
            {confirmed ? (
              <div className="text-center space-y-5 py-8">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto"
                  style={{ background: 'rgba(5,150,105,0.15)', border: '1px solid rgba(5,150,105,0.4)' }}
                >
                  <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-white">
                    {mode === 'mint' && auctionChoice === 'mint_only'
                      ? 'NFT Minted to Your Wallet!'
                      : 'Auction Live on Sepolia!'}
                  </h3>
                  <p className="text-slate-400 text-sm mt-1">
                    {artifacts.auctionId ? `Auction #${artifacts.auctionId}` : ''}
                    {artifacts.mintedTokenId ? ` · Token ID #${artifacts.mintedTokenId}` : ''}
                    {mode === 'mint' && auctionChoice === 'mint_only' && ' · Saved in your personal collection'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Artwork and metadata are permanently recorded on IPFS & on-chain.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {txLinks.map((tx) => (
                    <a
                      key={tx.hash}
                      href={etherscanLink('tx', tx.hash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-purple-300 hover:text-purple-200 text-xs px-3 py-1.5 rounded-lg"
                      style={{ background: 'rgba(124,58,237,0.1)', border: '1px solid rgba(139,92,246,0.25)' }}
                    >
                      <span>{tx.label}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
                  {/* 🦊 Add to MetaMask button */}
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.ethereum) {
                        toast.error('MetaMask extension not found.');
                        return;
                      }
                      const contractAddr = mode === 'mint' ? NFT_CONTRACT_ADDRESS : form.nftAddress.trim();
                      const tokenId = artifacts.mintedTokenId || form.tokenId.trim();
                      try {
                        const wasAdded = await window.ethereum.request({
                          method: 'wallet_watchAsset',
                          params: {
                            type: 'ERC721',
                            options: {
                              address: contractAddr,
                              tokenId: String(tokenId),
                            },
                          },
                        });
                        if (wasAdded) toast.success('NFT added to MetaMask!');
                      } catch (err) {
                        toast.error(friendlyError(err) || 'Import token #' + tokenId + ' in MetaMask manually.');
                      }
                    }}
                    className="inline-flex items-center gap-2 font-semibold px-5 py-2.5 rounded-xl cursor-pointer text-sm transition-all text-amber-300 hover:text-amber-200"
                    style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)' }}
                  >
                    <span>🦊 Add to MetaMask</span>
                  </button>

                  {/* If user minted only, provide one-click start auction */}
                  {mode === 'mint' && auctionChoice === 'mint_only' ? (
                    <button
                      type="button"
                      onClick={startAuctionForMinted}
                      className="inline-flex items-center gap-2 text-white font-semibold px-5 py-2.5 rounded-xl cursor-pointer text-sm transition-all hover:brightness-110"
                      style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
                    >
                      <Gavel className="w-4 h-4" />
                      <span>Start Auction for this NFT</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('/explore')}
                      className="inline-flex items-center gap-2 text-white font-semibold px-5 py-2.5 rounded-xl cursor-pointer text-sm transition-all hover:brightness-110"
                      style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
                    >
                      <Compass className="w-4 h-4" />
                      <span>View in Explore</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate('/my-auctions')}
                    className="inline-flex items-center gap-2 font-semibold px-5 py-2.5 rounded-xl cursor-pointer text-sm transition-all text-slate-300 hover:text-white"
                    style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}
                  >
                    <Gavel className="w-4 h-4" />
                    <span>My Auctions</span>
                  </button>
                  <button
                    type="button"
                    onClick={reset}
                    className="px-4 py-2.5 rounded-xl text-slate-400 hover:text-white text-sm cursor-pointer"
                  >
                    {mode === 'mint' ? 'Mint Another NFT' : 'List Another NFT'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {errors.contract && (
                  <div className="p-3 rounded-xl text-xs text-red-300 flex items-center gap-2"
                    style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)' }}>
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errors.contract}</span>
                  </div>
                )}

                {mode === 'mint' && (
                  <div className="space-y-3 pb-2">
                    <label className="block text-xs font-semibold text-slate-300">
                      Listing Preference (Your Choice)
                    </label>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {/* Option A: Mint Only */}
                      <div
                        onClick={() => !isSubmitting && setAuctionChoice('mint_only')}
                        className={`p-3.5 rounded-xl border cursor-pointer transition-all select-none ${
                          auctionChoice === 'mint_only'
                            ? 'border-purple-500 bg-purple-500/10 ring-1 ring-purple-500/30'
                            : 'border-white/5 bg-white/[0.02] hover:border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                            Mint to Wallet (No Auction)
                          </span>
                          <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            auctionChoice === 'mint_only' ? 'border-purple-400 bg-purple-500' : 'border-slate-600'
                          }`}>
                            {auctionChoice === 'mint_only' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">
                          Mint NFT directly to your connected wallet. Keep it in your wallet, view it in MetaMask, or start an auction whenever you want.
                        </p>
                      </div>

                      {/* Option B: Mint & Start Auction */}
                      <div
                        onClick={() => !isSubmitting && setAuctionChoice('auction')}
                        className={`p-3.5 rounded-xl border cursor-pointer transition-all select-none ${
                          auctionChoice === 'auction'
                            ? 'border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500/30'
                            : 'border-white/5 bg-white/[0.02] hover:border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                            <Gavel className="w-3.5 h-3.5 text-cyan-400" />
                            Mint & Start Auction
                          </span>
                          <span className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            auctionChoice === 'auction' ? 'border-cyan-400 bg-cyan-500' : 'border-slate-600'
                          }`}>
                            {auctionChoice === 'auction' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">
                          Mint the NFT and immediately list it for live on-chain public bidding on Gavel Marketplace.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {mode === 'mint' ? (
                  <>
                    <Field label="Artwork Image (Auto IPFS Pin)" required>
                      <ImageUploadZone
                        preview={imagePreview}
                        ipfsUri={artifacts.imageIpfsUri}
                        uploadingIpfs={uploadingIpfs}
                        fileError={fileError}
                        disabled={isSubmitting || Boolean(artifacts.tokenUri)}
                        onFileSelect={handleFileSelect}
                        onClear={() => {
                          setImageFile(null);
                          setImagePreview('');
                          setFileError('');
                          setArtifacts((prev) => ({ ...prev, imageIpfsUri: '' }));
                        }}
                      />
                    </Field>

                    <Field label="NFT Name" required error={errors.name}>
                      <input
                        type="text"
                        placeholder="e.g. Cyber Genesis #01"
                        value={form.name}
                        disabled={isSubmitting || Boolean(artifacts.tokenUri)}
                        onChange={(e) => update('name', e.target.value)}
                        style={ic(errors.name)}
                      />
                    </Field>

                    <Field label="Description">
                      <textarea
                        rows={2}
                        placeholder="Describe your digital collectible…"
                        value={form.description}
                        disabled={isSubmitting || Boolean(artifacts.tokenUri)}
                        onChange={(e) => update('description', e.target.value)}
                        style={{ ...ic(), resize: 'none' }}
                      />
                    </Field>

                    {/* Optional Attributes */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-medium text-slate-400">Attributes / Traits (Optional)</label>
                        <button
                          type="button"
                          disabled={isSubmitting || Boolean(artifacts.tokenUri)}
                          onClick={addAttribute}
                          className="inline-flex items-center gap-1 text-xs text-purple-400 hover:text-purple-300 cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Trait</span>
                        </button>
                      </div>
                      {attributes.map((attr, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="Trait (e.g. Rarity)"
                            value={attr.trait_type}
                            disabled={isSubmitting || Boolean(artifacts.tokenUri)}
                            onChange={(e) => updateAttribute(idx, 'trait_type', e.target.value)}
                            style={ic()}
                          />
                          <input
                            type="text"
                            placeholder="Value (e.g. Legendary)"
                            value={attr.value}
                            disabled={isSubmitting || Boolean(artifacts.tokenUri)}
                            onChange={(e) => updateAttribute(idx, 'value', e.target.value)}
                            style={ic()}
                          />
                          <button
                            type="button"
                            disabled={isSubmitting || Boolean(artifacts.tokenUri)}
                            onClick={() => removeAttribute(idx)}
                            aria-label="Remove attribute"
                            className="p-2.5 rounded-xl text-slate-500 hover:text-red-400 cursor-pointer disabled:opacity-50"
                            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="space-y-4">
                    {/* Quick-picker for tokens owned in user's wallet */}
                    {walletOwnedTokens.length > 0 && (
                      <div
                        className="p-3.5 rounded-xl space-y-2"
                        style={{ background: 'rgba(124,58,237,0.08)', border: '1px solid rgba(139,92,246,0.25)' }}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-purple-300 flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            Your Minted NFTs (Quick Select):
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {walletOwnedTokens.length} in wallet
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {walletOwnedTokens.map((t) => {
                            const isSelected =
                              form.tokenId === t.tokenId &&
                              form.nftAddress.toLowerCase() === t.contract.toLowerCase();
                            return (
                              <button
                                key={t.tokenId}
                                type="button"
                                onClick={() => {
                                  update('nftAddress', t.contract);
                                  update('tokenId', t.tokenId);
                                  tryAutoFetch(t.contract, t.tokenId);
                                }}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer transition-all ${
                                  isSelected
                                    ? 'bg-purple-600 text-white ring-2 ring-purple-400 shadow-md shadow-purple-500/20'
                                    : 'bg-white/5 hover:bg-white/10 text-slate-300'
                                }`}
                              >
                                <span className="font-mono font-bold text-cyan-400">#{t.tokenId}</span>
                                <span className="truncate max-w-[130px]">{t.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="grid sm:grid-cols-2 gap-4">
                      <Field label="NFT Contract Address" required error={errors.nftAddress}>
                        <input
                          type="text"
                          placeholder="0x…"
                          value={form.nftAddress}
                          disabled={isSubmitting}
                          onChange={(e) => handleAddressChange(e.target.value)}
                          style={ic(errors.nftAddress)}
                          className="font-mono"
                        />
                      </Field>
                      <Field label="Token ID" required error={errors.tokenId}>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            placeholder="1"
                            value={form.tokenId}
                            disabled={isSubmitting}
                            onChange={(e) => handleTokenIdChange(e.target.value)}
                            style={ic(errors.tokenId)}
                          />
                          {fetching && (
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-purple-400 animate-pulse">
                              Loading…
                            </span>
                          )}
                        </div>
                      </Field>
                    </div>
                  </div>
                )}

                {/* Show Price & Duration fields ONLY if user wants an auction */}
                {(mode === 'existing' || auctionChoice === 'auction') ? (
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Field label="Starting Price (ETH)" required error={errors.startPrice}>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        placeholder="0.01"
                        value={form.startPrice}
                        disabled={isSubmitting}
                        onChange={(e) => update('startPrice', e.target.value)}
                        style={ic(errors.startPrice)}
                      />
                    </Field>
                    <Field label="Auction Duration" required error={errors.duration}>
                      <select
                        value={form.duration}
                        disabled={isSubmitting}
                        onChange={(e) => update('duration', e.target.value)}
                        style={{ ...ic(errors.duration), cursor: 'pointer' }}
                      >
                        {DURATION_OPTIONS.map((d) => (
                          <option key={d.value} value={d.value}>{d.label}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                ) : (
                  <div
                    className="p-3 rounded-xl text-xs flex items-center gap-2"
                    style={{ background: 'rgba(124,58,237,0.06)', border: '1px solid rgba(139,92,246,0.2)', color: '#c4b5fd' }}
                  >
                    <Sparkles className="w-4 h-4 shrink-0 text-purple-400" />
                    <span>No reserve price or duration needed. This NFT will be minted directly to your connected wallet.</span>
                  </div>
                )}

                {/* Per-step error + Retry */}
                {failedStep && stepError && (
                  <div
                    className="p-3.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)' }}
                  >
                    <div className="flex items-start gap-2 text-xs text-red-300">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{stepError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => runFlow(failedStep)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white shrink-0 cursor-pointer"
                      style={{ background: 'linear-gradient(135deg, #7c3aed, #0891b2)' }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry Step</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => runFlow(failedStep || null)}
                  disabled={isSubmitting}
                  className="w-full py-3 rounded-xl font-semibold text-sm text-white cursor-pointer inline-flex items-center justify-center gap-2 transition-all duration-200 hover:brightness-110 disabled:opacity-50"
                  style={{
                    background: mode === 'mint' && auctionChoice === 'mint_only'
                      ? 'linear-gradient(135deg, #7c3aed, #6366f1)'
                      : 'linear-gradient(135deg, #7c3aed, #0891b2)'
                  }}
                >
                  {isSubmitting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
                  <span>
                    {isSubmitting
                      ? activeStep === 'ipfs'
                        ? '1/2 Uploading Metadata to IPFS…'
                        : activeStep === 'mint'
                        ? '2/2 Minting NFT on Sepolia…'
                        : activeStep === 'approve'
                        ? '3/4 Approving Marketplace…'
                        : '4/4 Listing Auction…'
                      : mode === 'mint'
                      ? (auctionChoice === 'mint_only' ? 'Mint NFT to Wallet' : 'Mint & Start Auction')
                      : 'Approve & Start Auction'}
                  </span>
                </button>
              </>
            )}
          </div>

          {/* Live Preview & Metadata JSON Inspector */}
          <div className="lg:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Live Preview</p>
              <div
                className="flex gap-1 p-0.5 rounded-lg text-[11px]"
                style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
              >
                <button
                  type="button"
                  onClick={() => setPreviewTab('card')}
                  className={`px-2.5 py-1 rounded cursor-pointer transition-all flex items-center gap-1 ${
                    previewTab === 'card' ? 'bg-purple-600/50 text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>Card</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('json')}
                  className={`px-2.5 py-1 rounded cursor-pointer transition-all flex items-center gap-1 ${
                    previewTab === 'json' ? 'bg-purple-600/50 text-white font-medium' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Code className="w-3 h-3" />
                  <span>IPFS JSON</span>
                </button>
              </div>
            </div>

            {previewTab === 'card' ? (
              <div className="rounded-2xl overflow-hidden" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                <PlaceholderImage
                  id={Number(previewTokenId) || 1}
                  src={previewImage}
                  alt={form.name || 'Preview'}
                  className="aspect-square w-full text-4xl"
                />
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm text-white truncate">
                      {form.name.trim() || existingMeta?.name || `NFT #${previewTokenId}`}
                    </h3>
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-lg shrink-0 text-slate-400"
                      style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}
                    >
                      Preview
                    </span>
                  </div>
                  {(form.description.trim() || existingMeta?.description) && (
                    <p className="text-xs text-slate-400 line-clamp-2">
                      {form.description.trim() || existingMeta?.description}
                    </p>
                  )}
                  <p className="text-xs text-slate-500 truncate font-mono">
                    {previewContract} · #{previewTokenId}
                  </p>

                  {/* Attributes preview pills */}
                  {attributes.filter((a) => a.trait_type.trim() && a.value.trim()).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {attributes
                        .filter((a) => a.trait_type.trim() && a.value.trim())
                        .map((a, i) => (
                          <span
                            key={i}
                            className="text-[10px] px-2 py-0.5 rounded-md text-purple-300 font-mono"
                            style={{ background: 'rgba(124,58,237,0.12)', border: '1px solid rgba(139,92,246,0.2)' }}
                          >
                            {a.trait_type}: {a.value}
                          </span>
                        ))}
                    </div>
                  )}

                  <div className="flex justify-between items-center pt-2.5 border-t text-sm" style={{ borderColor: 'rgba(255,255,255,0.06)' }}>
                    {mode === 'mint' && auctionChoice === 'mint_only' ? (
                      <>
                        <div>
                          <span className="text-[11px] text-slate-500 block">Action</span>
                          <span className="text-purple-300 font-semibold text-xs">Direct to Wallet</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[11px] text-slate-500 block">Auction</span>
                          <span className="text-slate-400 text-xs">Optional later</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <span className="text-[11px] text-slate-500 block">Reserve Price</span>
                          <span className="text-purple-300 font-bold tabular-nums">
                            {form.startPrice || '0.00'} <span className="text-slate-400 font-normal text-xs">ETH</span>
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[11px] text-slate-500 block">Duration</span>
                          <span className="text-slate-200 text-xs">
                            {DURATION_OPTIONS.find((d) => d.value === form.duration)?.label || `${form.duration}s`}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="p-4 rounded-2xl space-y-2 font-mono text-xs"
                style={{ background: 'rgba(10,10,20,0.95)', border: '1px solid rgba(139,92,246,0.25)' }}
              >
                <div className="flex items-center justify-between text-slate-400 pb-2 border-b border-white/5">
                  <span className="flex items-center gap-1.5 text-purple-300 font-semibold">
                    <FileCheck className="w-3.5 h-3.5" />
                    OpenSea Standard Metadata JSON
                  </span>
                  <span className="text-[10px] text-slate-500">Auto-created</span>
                </div>
                <pre className="text-slate-300 text-[11px] overflow-x-auto leading-relaxed max-h-72 p-2 rounded-lg bg-black/40">
                  {JSON.stringify(liveMetadataJson, null, 2)}
                </pre>
                <p className="text-[10px] text-slate-500 pt-1">
                  This JSON file is pinned directly to IPFS upon clicking Mint.
                </p>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </NetworkGuard>
  );
}
