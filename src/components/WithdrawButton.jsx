import { initContract } from '../utils/contract';
import { useEffect, useState } from 'react';
import { ethers } from 'ethers';

function WithdrawButton() {
  const [balance, setBalance] = useState('0');

  const loadBalance = async () => {
    try {
      const { contract, signer } = await initContract();
      const addr = await signer.getAddress();
      const bal = await contract.getBalance(addr);
      setBalance(ethers.formatEther(bal));
    } catch (err) {
      console.error(err);
    }
  };

  const handleWithdraw = async () => {
    try {
      const { contract } = await initContract();
      const tx = await contract.withdraw();
      await tx.wait();
      alert('Withdraw successful');
      loadBalance();
    } catch (err) {
      console.error(err);
      alert(err?.message || 'Withdraw failed');
    }
  };

  useEffect(() => {
    loadBalance();
    const interval = setInterval(loadBalance, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <p style={{ margin: 0 }}>Balance: {balance} ETH</p>
      <button onClick={handleWithdraw}>Withdraw</button>
    </div>
  );
}

export default WithdrawButton;
