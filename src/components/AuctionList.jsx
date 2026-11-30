import React, { useEffect, useState } from 'react';
import { initContract } from '../utils/contract';
import { ethers } from 'ethers';

function AuctionList() {
  const [auctions, setAuctions] = useState([]);

  const loadAuctions = async () => {
    try {
      const { contract, signer } = await initContract();
      const count = await contract.auctionCount();
      const list = [];
      for (let i = 1; i <= count; i++) {
        const a = await contract.getAuction(i);
        list.push({ id: i, ...a });
      }
      setAuctions(list);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadAuctions();
    const interval = setInterval(loadAuctions, 10000);
    return () => clearInterval(interval);
  }, []);

  const remaining = (endTime) => {
    const now = Math.floor(Date.now() / 1000);
    return Math.max(0, Number(endTime) - now);
  };

  return (
    <div className="card">
      <h2>Active Auctions</h2>
      <table>
        <thead>
          <tr>
            <th>ID</th><th>Seller</th><th>NFT</th><th>TokenId</th><th>Start Price (ETH)</th><th>Highest Bid (ETH)</th><th>Highest Bidder</th><th>Ends In (s)</th>
          </tr>
        </thead>
        <tbody>
          {auctions.filter(a => a.active).map(a => (
            <tr key={a.id}>
              <td>{a.id}</td>
              <td>{a.seller}</td>
              <td>{a.nft}</td>
              <td>{a.tokenId.toString()}</td>
              <td>{ethers.formatEther(a.startPrice)}</td>
              <td>{ethers.formatEther(a.highestBid)}</td>
              <td>{a.highestBidder}</td>
              <td>{remaining(a.endTime)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default AuctionList;
