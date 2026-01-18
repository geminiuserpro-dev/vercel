import React from 'react';

const SandboxStateBadge = ({ state }: { state: any }) => {
  const stateStr = (typeof state === 'string' ? state : state?.name || 'unknown').toLowerCase();
  
  let colorClass = 'bg-gray-100 dark:bg-gray-500/20 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-500/30';
  if (stateStr === 'running' || stateStr === 'started') {
    colorClass = 'bg-green-100 dark:bg-green-500/20 text-green-700 dark:text-green-300 border-green-200 dark:border-green-500/30';
  } else if (stateStr === 'error') {
    colorClass = 'bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30';
  } else if (['stopping', 'starting', 'creating', 'deleting'].some(s => stateStr.includes(s))) {
    colorClass = 'bg-yellow-100 dark:bg-yellow-500/20 text-yellow-700 dark:text-yellow-300 border-yellow-200 dark:border-yellow-500/30 animate-pulse';
  }

  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${colorClass} uppercase tracking-wider`}>
      {stateStr}
    </span>
  );
};

export default SandboxStateBadge;