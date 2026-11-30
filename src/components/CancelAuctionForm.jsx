import React, { useState } from 'react';
import { initContract } from '../utils/contract';

function CancelAuctionForm() {
  const [auctionId, setAuctionId] = useState('');

  const handleSubmit = async e => {
    e.preventDefault();
    try {
      const { contract } = await initContract();
      const tx = await contract.cancelAuction(Number(auctionId));
      await tx.wait();
      alert('Auction cancelled');
    } catch (err) {
      console.error(err);
      alert(err?.message || 'Error cancelling auction');
    }
  };

  return (
    <form className="card" onSubmit={handleSubmit}>
      <h2>Cancel Auction</h2>
      <input
        name="auctionId"
        placeholder="Auction ID"
        value={auctionId}
        onChange={e => setAuctionId(e.target.value)}
        required
      />
      <button type="submit">Cancel</button>
    </form>
  );
}

export default CancelAuctionForm;