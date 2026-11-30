import React from 'react';

const styles = {
  Live: 'bg-green-500/20 text-green-400 border-green-500/40',
  Ended: 'bg-red-500/20 text-red-400 border-red-500/40',
  Cancelled: 'bg-gray-500/20 text-gray-400 border-gray-500/40',
  Won: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
};

export default function StatusBadge({ status }) {
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${styles[status] || styles.Ended}`}>
      {status}
    </span>
  );
}
