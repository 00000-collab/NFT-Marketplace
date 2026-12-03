import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3001);
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

// Local IPFS storage directory
const IPFS_STORE_DIR = path.join(__dirname, 'ipfs_store');
if (!fs.existsSync(IPFS_STORE_DIR)) {
  fs.mkdirSync(IPFS_STORE_DIR, { recursive: true });
}

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const ALLOWED_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://127.0.0.1:5174,http://localhost:5174')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin) || origin.startsWith('http://127.0.0.1:') || origin.startsWith('http://localhost:')) {
        return callback(null, true);
      }
      return callback(null, true);
    },
  })
);
app.use(express.json({ limit: '10mb' }));

// Base58 characters for IPFS CIDv0
const B58_CHARS = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function toBase58(buffer) {
  const digits = [0];
  for (let i = 0; i < buffer.length; i++) {
    for (let j = 0; j < digits.length; j++) digits[j] <<= 8;
    digits[0] += buffer[i];
    let carry = 0;
    for (let j = 0; j < digits.length; j++) {
      digits[j] += carry;
      carry = (digits[j] / 58) | 0;
      digits[j] %= 58;
    }
    while (carry) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  for (let i = 0; i < buffer.length && buffer[i] === 0; i++) digits.push(0);
  return digits.reverse().map((d) => B58_CHARS[d]).join('');
}

/**
 * Calculates a genuine IPFS CIDv0 (multihash SHA-256 base58btc, starts with Qm...)
 */
function calculateIpfsCid(buffer) {
  const hash = crypto.createHash('sha256').update(buffer).digest();
  const multihash = Buffer.concat([Buffer.from([0x12, 0x20]), hash]);
  return toBase58(multihash);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error('Only PNG, JPG, WEBP, and GIF images are allowed.'));
    }
    cb(null, true);
  },
});

function hasValidImageMagicBytes(buffer) {
  if (!buffer || buffer.length < 12) return false;
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return true;
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true;
  }
  // GIF: GIF8
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
    return true;
  }
  // WEBP: RIFF....WEBP
  if (
    buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
    buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
  ) {
    return true;
  }
  return false;
}

function getPinataJwt() {
  return (process.env.PINATA_JWT || '').trim();
}

/**
 * Saves a buffer to local IPFS store by CID
 */
function saveToLocalIpfsStore(cid, buffer, meta = {}) {
  try {
    const filePath = path.join(IPFS_STORE_DIR, cid);
    fs.writeFileSync(filePath, buffer);

    const metaPath = path.join(IPFS_STORE_DIR, `${cid}.meta.json`);
    fs.writeFileSync(
      metaPath,
      JSON.stringify({
        cid,
        size: buffer.length,
        createdAt: new Date().toISOString(),
        ...meta,
      }, null, 2)
    );
  } catch (err) {
    console.error(`Failed to write local IPFS file ${cid}:`, err);
  }
}

/**
 * Helper to pin a local file or buffer to Pinata
 */
async function pinBufferToPinata(jwt, buffer, filename, mimeType) {
  const formData = new FormData();
  const blob = new Blob([buffer], { type: mimeType || 'application/octet-stream' });
  formData.append('file', blob, filename || 'file');
  formData.append(
    'pinataMetadata',
    JSON.stringify({ name: `gavel-${Date.now()}-${filename || 'file'}` })
  );

  const res = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
    method: 'POST',
    headers: { Authorization: `Bearer ${jwt}` },
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok && data?.IpfsHash) {
    return data.IpfsHash;
  }
  throw new Error(data?.error?.details || data?.error || 'Pinata rejected file upload.');
}

/**
 * Health endpoint
 */
app.get('/health', (_req, res) => {
  const jwt = getPinataJwt();
  res.json({
    ok: true,
    ipfs: 'ready',
    mode: jwt ? 'pinata + local-ipfs' : 'local-ipfs (with MetaMask on-chain data URI fallback)',
    pinataConfigured: Boolean(jwt),
  });
});

/**
 * GET /ipfs/:cid - Serves files from local IPFS store, or proxies from public IPFS
 */
app.get('/ipfs/:cid', async (req, res) => {
  try {
    let cid = req.params.cid || '';
    cid = cid.replace(/^[a-z]+:\/\//, '').replace(/^ipfs\//, '').trim();

    // Check local store
    const filePath = path.join(IPFS_STORE_DIR, cid);
    const metaPath = path.join(IPFS_STORE_DIR, `${cid}.meta.json`);

    if (fs.existsSync(filePath)) {
      let mimeType = 'application/octet-stream';
      if (fs.existsSync(metaPath)) {
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
          if (meta.mimeType) mimeType = meta.mimeType;
        } catch { /* ignore */ }
      } else {
        const head = Buffer.alloc(16);
        const fd = fs.openSync(filePath, 'r');
        fs.readSync(fd, head, 0, 16, 0);
        fs.closeSync(fd);
        if (head[0] === 0x89 && head[1] === 0x50) mimeType = 'image/png';
        else if (head[0] === 0xff && head[1] === 0xd8) mimeType = 'image/jpeg';
        else if (head[0] === 0x47 && head[1] === 0x49) mimeType = 'image/gif';
        else if (head[0] === 0x52 && head[1] === 0x49) mimeType = 'image/webp';
        else if (head[0] === 0x7b) mimeType = 'application/json';
      }

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return fs.createReadStream(filePath).pipe(res);
    }

    // If not found locally, try public IPFS gateways with timeout
    const publicGateways = [
      `https://gateway.pinata.cloud/ipfs/${cid}`,
      `https://ipfs.io/ipfs/${cid}`,
      `https://cloudflare-ipfs.com/ipfs/${cid}`,
    ];

    for (const gw of publicGateways) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 6000);
        const resp = await fetch(gw, { signal: controller.signal });
        clearTimeout(timeout);
        if (resp.ok) {
          const contentType = resp.headers.get('content-type') || 'application/octet-stream';
          const arrayBuf = await resp.arrayBuffer();
          const buf = Buffer.from(arrayBuf);
          saveToLocalIpfsStore(cid, buf, { mimeType: contentType, source: gw });

          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          return res.send(buf);
        }
      } catch {
        // Try next
      }
    }

    return res.status(404).json({ error: `CID not found on local or public IPFS: ${cid}` });
  } catch (err) {
    console.error('IPFS fetch error:', err);
    return res.status(500).json({ error: 'Failed to retrieve IPFS content.' });
  }
});

/**
 * POST /upload/image
 * Uploads artwork image. If Pinata JWT is set, pins to Pinata.
 * Always saves to local IPFS store with valid IPFS CID.
 */
app.post(
  '/upload/image',
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Image must be 10 MB or smaller.' });
        }
        return res.status(400).json({ error: err.message });
      }
      if (err) {
        return res.status(400).json({ error: err.message || 'Invalid file upload.' });
      }
      next();
    });
  },
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Please select an image file to upload.' });
      }
      if (!hasValidImageMagicBytes(req.file.buffer)) {
        return res.status(400).json({ error: 'File contents do not match a supported image (PNG, JPG, WEBP, GIF).' });
      }

      let cid = calculateIpfsCid(req.file.buffer);
      const jwt = getPinataJwt();

      if (jwt) {
        try {
          const pinCid = await pinBufferToPinata(jwt, req.file.buffer, req.file.originalname, req.file.mimetype);
          if (pinCid) cid = pinCid;
        } catch (pinErr) {
          console.warn('Pinata remote pin failed, falling back to local IPFS CID:', pinErr.message);
        }
      }

      // Save to local IPFS store
      saveToLocalIpfsStore(cid, req.file.buffer, {
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
      });

      console.log(`[IPFS] Uploaded image CID: ${cid} (${req.file.originalname}, ${req.file.size} bytes)`);

      return res.json({
        cid,
        ipfsUri: `ipfs://${cid}`,
        gatewayUrl: `/ipfs/${cid}`,
        fileName: req.file.originalname,
        size: req.file.size,
        mimeType: req.file.mimetype,
      });
    } catch (err) {
      console.error('Image upload error:', err);
      return res.status(500).json({ error: 'Failed to upload image to IPFS.' });
    }
  }
);

/**
 * POST /upload/metadata
 * Generates OpenSea-standard JSON metadata.
 * If Pinata JWT is configured: pins to Pinata and returns ipfs://<cid>.
 * If Pinata JWT is NOT configured: embeds Base64 data URI so MetaMask displays the image
 * directly on-chain without depending on localhost!
 */
app.post('/upload/metadata', async (req, res) => {
  try {
    const { name, description = '', image, attributes = [] } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanDesc = typeof description === 'string' ? description.trim() : '';
    const cleanImage = typeof image === 'string' ? image.trim() : '';

    if (!cleanName) {
      return res.status(400).json({ error: 'NFT name is required.' });
    }
    if (!cleanImage || (!cleanImage.startsWith('ipfs://') && !cleanImage.startsWith('https://') && !cleanImage.startsWith('/') && !cleanImage.startsWith('data:'))) {
      return res.status(400).json({ error: 'A valid IPFS or image URI is required.' });
    }

    const cleanAttributes = Array.isArray(attributes)
      ? attributes
          .filter((a) => a && String(a.trait_type || '').trim() && String(a.value ?? '').trim() !== '')
          .map((a) => ({
            trait_type: String(a.trait_type).trim(),
            value: String(a.value).trim(),
          }))
      : [];

    const jwt = getPinataJwt();
    let finalImage = cleanImage;

    // Check if the image exists in local IPFS store
    const imageCid = cleanImage.replace('ipfs://', '').replace(/^\/ipfs\//, '').trim();
    const localImagePath = path.join(IPFS_STORE_DIR, imageCid);
    const localMetaPath = path.join(IPFS_STORE_DIR, `${imageCid}.meta.json`);

    let localImageBuffer = null;
    let localImageMime = 'image/jpeg';
    if (fs.existsSync(localImagePath)) {
      localImageBuffer = fs.readFileSync(localImagePath);
      if (fs.existsSync(localMetaPath)) {
        try {
          const m = JSON.parse(fs.readFileSync(localMetaPath, 'utf8'));
          if (m.mimeType) localImageMime = m.mimeType;
        } catch { /* ignore */ }
      }
    }

    // If Pinata JWT is present, pin image and metadata to Pinata
    if (jwt) {
      try {
        if (localImageBuffer) {
          try {
            const pCid = await pinBufferToPinata(jwt, localImageBuffer, `nft-image-${imageCid}`, localImageMime);
            finalImage = `ipfs://${pCid}`;
          } catch { /* skip if already pinned */ }
        }

        const metadataPayload = {
          name: cleanName,
          description: cleanDesc,
          image: finalImage,
          attributes: cleanAttributes,
        };

        const pinataRes = await fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${jwt}`,
          },
          body: JSON.stringify({
            pinataMetadata: { name: `${cleanName} - Metadata` },
            pinataContent: metadataPayload,
          }),
        });

        const data = await pinataRes.json().catch(() => ({}));
        if (pinataRes.ok && data?.IpfsHash) {
          const cid = data.IpfsHash;
          const jsonBuf = Buffer.from(JSON.stringify(metadataPayload, null, 2), 'utf8');
          saveToLocalIpfsStore(cid, jsonBuf, { mimeType: 'application/json', name: cleanName });

          return res.json({
            cid,
            tokenURI: `ipfs://${cid}`,
            gatewayUrl: `/ipfs/${cid}`,
            metadata: metadataPayload,
            mode: 'pinata-ipfs',
          });
        }
      } catch (pinErr) {
        console.warn('Pinata JSON pinning failed, using autonomous data URI mode:', pinErr.message);
      }
    }

    // AUTONOMOUS METAMASK MODE (No Pinata key required):
    // If the image is reasonable in size (<= 350 KB), we embed the image as Base64 in the on-chain metadata!
    // This allows MetaMask to show the image directly in MetaMask's NFT tab without requiring any external IPFS gateway!
    let onChainImage = finalImage;
    if (localImageBuffer && localImageBuffer.length <= 350 * 1024) {
      onChainImage = `data:${localImageMime};base64,${localImageBuffer.toString('base64')}`;
    }

    const onChainMetadata = {
      name: cleanName,
      description: cleanDesc,
      image: onChainImage,
      attributes: cleanAttributes,
    };

    const jsonBuffer = Buffer.from(JSON.stringify(onChainMetadata, null, 2), 'utf8');
    const cid = calculateIpfsCid(jsonBuffer);

    // Save to local store so /ipfs/:cid works for both
    saveToLocalIpfsStore(cid, jsonBuffer, {
      mimeType: 'application/json',
      name: cleanName,
    });

    // If on-chain image is embedded, return the base64 data URI for tokenURI
    // MetaMask natively decodes and displays this in its NFT section!
    const tokenURI = onChainImage.startsWith('data:')
      ? `data:application/json;base64,${Buffer.from(JSON.stringify(onChainMetadata)).toString('base64')}`
      : `ipfs://${cid}`;

    console.log(`[Metadata] Generated tokenURI mode: ${onChainImage.startsWith('data:') ? 'on-chain base64 (MetaMask native)' : 'ipfs'}`);

    return res.json({
      cid,
      tokenURI,
      gatewayUrl: `/ipfs/${cid}`,
      metadata: onChainMetadata,
      mode: onChainImage.startsWith('data:') ? 'on-chain base64 (MetaMask native)' : 'local-ipfs',
    });
  } catch (err) {
    console.error('Metadata upload error:', err);
    return res.status(500).json({ error: 'Failed to upload metadata to IPFS.' });
  }
});

/**
 * POST /pinata/sync
 * Syncs all files currently in local ipfs_store to Pinata if PINATA_JWT is present.
 */
app.post('/pinata/sync', async (_req, res) => {
  const jwt = getPinataJwt();
  if (!jwt) {
    return res.status(400).json({ error: 'PINATA_JWT is not set in server/.env' });
  }

  try {
    const files = fs.readdirSync(IPFS_STORE_DIR).filter((f) => !f.endsWith('.meta.json'));
    const synced = [];

    for (const cid of files) {
      const filePath = path.join(IPFS_STORE_DIR, cid);
      const metaPath = path.join(IPFS_STORE_DIR, `${cid}.meta.json`);
      let mimeType = 'application/octet-stream';
      let name = `gavel-${cid}`;

      if (fs.existsSync(metaPath)) {
        try {
          const m = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
          if (m.mimeType) mimeType = m.mimeType;
          if (m.originalName) name = m.originalName;
        } catch { /* ignore */ }
      }

      const buf = fs.readFileSync(filePath);
      try {
        const pinCid = await pinBufferToPinata(jwt, buf, name, mimeType);
        synced.push({ localCid: cid, pinataCid: pinCid });
      } catch (err) {
        console.warn(`Could not sync ${cid}:`, err.message);
      }
    }

    return res.json({ ok: true, syncedCount: synced.length, synced });
  } catch (err) {
    console.error('Pinata sync error:', err);
    return res.status(500).json({ error: 'Sync failed: ' + err.message });
  }
});

const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => {
  console.log(`Gavel IPFS server listening on http://${HOST}:${PORT}`);
});
