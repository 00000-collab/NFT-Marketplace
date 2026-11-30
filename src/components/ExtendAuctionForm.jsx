import React, { useState } from 'react';
import { initContract } from '../utils/contract';
import { ethers } from 'ethers';

function ExtendAuctionForm() {
  const [data, setData] = useState({ auctionId: '', extraTime: '' });
  const handleChange = e => setData({ ...data, [e.target.name]: e.target.value });

  const handleSubmit = async e => {
    e.preventDefault();
    try {
      const { contract } = await initContract();
      const tx = await contract.extendAuction(
        Number(data.auctionId),
        Number(data.extraTime)
      );
      await tx.wait();
      alert('Auction extended');
    } catch (err) {
      console.error(err);
      alert(err?.message || 'Error extending auction');
    }
  };

  return (
    <form className="card" onSubmit={handleSubmit}>
      <h2>Extend Auction</h2>
      <input name="auctionId" placeholder="Auction ID" value={data.auctionId} onChange={handleChange} required />
      <input name="extraTime" placeholder="Extra time (seconds)" value={data.extraTime} onChange={handleChange} required />
      <button type="submit">Extend</button>
    </form>
  );
}

export default ExtendAuctionForm;