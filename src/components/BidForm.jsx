import React, { useState } from 'react';
import { initContract } from '../utils/contract';
import { ethers } from 'ethers';

function BidForm() {
  const [bidData, setBidData] = useState({ auctionId: '', amount: '' });

  const handleChange = e => setBidData({ ...bidData, [e.target.name]: e.target.value });

  const handleSubmit = async e => {
    e.preventDefault();
    try {
      const { contract } = await initContract();
      const tx = await contract.placeBid(
        Number(bidData.auctionId),
        { value: ethers.parseEther(bidData.amount) }
      );
      await tx.wait();
      alert('Bid placed successfully');
    } catch (err) {
      console.error(err);
      alert(err?.message || 'Error placing bid');
    }
  };

  return (
    <form className="card" onSubmit={handleSubmit}>
      <h2>Place Bid</h2>
      <input name="auctionId" placeholder="Auction ID" value={bidData.auctionId} onChange={handleChange} required />
      <input name="amount" placeholder="Bid amount (ETH)" value={bidData.amount} onChange={handleChange} required />
      <button type="submit">Bid</button>
    </form>
  );
}

export default BidForm;
