import React, { useState } from 'react';
import { initContract } from '../utils/contract';
import { ethers } from 'ethers';

function CreateAuctionForm() {
  const [form, setForm] = useState({ nft: '', tokenId: '', startPrice: '', duration: '' });
  const handleChange = e => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async e => {
    e.preventDefault();
    try {
      const { contract } = await initContract();
      const tx = await contract.createAuction(
        form.nft,
        Number(form.tokenId),
        ethers.parseEther(form.startPrice),
        Number(form.duration)
      );
      await tx.wait();
      alert('Auction created');
    } catch (err) {
      console.error(err);
      alert(err?.message || 'Error creating auction');
    }
  };

  return (
    <form className="card" onSubmit={handleSubmit}>
      <h2>Create Auction</h2>
      <input name="nft" placeholder="NFT contract address" value={form.nft} onChange={handleChange} required />
      <input name="tokenId" placeholder="Token ID" value={form.tokenId} onChange={handleChange} required />
      <input name="startPrice" placeholder="Start price (ETH)" value={form.startPrice} onChange={handleChange} required />
      <input name="duration" placeholder="Duration (seconds)" value={form.duration} onChange={handleChange} required />
      <button type="submit">Create</button>
    </form>
  );
}

export default CreateAuctionForm;
