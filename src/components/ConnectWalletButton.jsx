import React, { useState } from 'react';
import { initContract } from '../utils/contract';
import { ethers } from 'ethers';

function ConnectWalletButton() {
  const [address, setAddress] = useState('');

  const handleConnect = async () => {
    try {
      const { signer } = await initContract();
      const addr = await signer.getAddress();
      setAddress(ethers.getAddress(addr)); // checksum address
    } catch (err) {
      console.error(err);
      alert('Wallet connection failed');
    }
  };

  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
      <button onClick={handleConnect}>Connect Wallet</button>
      {address && <span>Connected: {address.slice(0, 6)}...{address.slice(-4)}</span>}
    </div>
  );
}

export default ConnectWalletButton;
