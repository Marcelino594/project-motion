import React from 'react';
import { Activity } from 'lucide-react';

interface TimelineScrubberProps {
  currentTime: number;
  totalDuration: number;
  onScrub: (value: number) => void;
}

export const TimelineScrubber: React.FC<TimelineScrubberProps> = ({
  currentTime,
  totalDuration,
  onScrub,
}) => {
  const progress = (currentTime / (totalDuration || 1)) * 100;

  return (
    <div className="w-full max-w-5xl mt-6 z-10">
      <div className="bg-[#121214] border border-[#27272a] p-4 rounded-2xl shadow-xl space-y-3">
        <div className="flex justify-between items-center text-[10px] font-mono font-bold tracking-widest text-zinc-500 uppercase">
          <div className="flex items-center space-x-2">
            <Activity className="w-3 h-3 text-indigo-400" />
            <span className="text-zinc-300 transition-colors">{currentTime.toFixed(2)}s</span>
          </div>
          <span className="bg-[#1c1c1f] px-2 py-0.5 rounded border border-[#27272a] text-zinc-400">
            {totalDuration.toFixed(2)}s Total
          </span>
        </div>
        <div className="relative group px-1">
          <input
            type="range"
            className="w-full h-1.5 bg-[#27272a] rounded-full appearance-none cursor-pointer accent-indigo-500 hover:accent-indigo-400 transition-all outline-none"
            min="0"
            max={Math.max(0.1, totalDuration)}
            step="0.01"
            value={currentTime}
            onChange={(e) => onScrub(parseFloat(e.target.value))}
          />
          {/* Progress track overlay for visual perfection */}
          <div 
            className="absolute left-1 top-[7px] h-1.5 bg-gradient-to-r from-indigo-600 to-violet-500 rounded-full pointer-events-none transition-[width] duration-75"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
};
