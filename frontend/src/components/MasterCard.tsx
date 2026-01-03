import React from 'react';
import { motion } from 'framer-motion';
import type { Master } from '../types';

interface MasterCardProps {
  master: Master;
  isSelected: boolean;
  onSelect: (masterId: string) => void;
}

export const MasterCard: React.FC<MasterCardProps> = ({
  master,
  isSelected,
  onSelect,
}) => {
  return (
    <motion.button
      whileHover={{ scale: 1.01, y: -2 }}
      whileTap={{ scale: 0.99 }}
      onClick={() => onSelect(master.id)}
      className={`
        w-full p-4 rounded-2xl text-left transition-all duration-200 border shadow-xl
        ${isSelected
          ? 'bg-amber-400/10 border-amber-400/70 shadow-[0_0_25px_rgba(251,191,36,0.15)]'
          : 'bg-gradient-to-br from-slate-900 to-slate-950 border-white/10 hover:border-white/25'
        }
      `}
    >
      <div className="flex items-start gap-4">
        {/* Avatar */}
        <div className={`
          w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold flex-shrink-0
          ${isSelected ? 'bg-amber-400 text-black' : 'bg-amber-400/10 text-amber-400'}
          transition-all duration-200
        `}>
          {master.photo ? (
            <img 
              src={master.photo} 
              alt={master.name} 
              className="w-full h-full rounded-full object-cover"
            />
          ) : (
            master.name.charAt(0)
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <h4 className={`text-lg font-bold mb-1 ${isSelected ? 'text-amber-100' : 'text-slate-50'}`}>
            {master.name}
          </h4>
          <p className="text-sm text-slate-500 mb-2">
            {master.experience}
          </p>
          <p className="text-sm text-slate-400 mb-2 line-clamp-2">
            {master.description}
          </p>
          <p className="text-sm text-amber-400 font-semibold">
            от {master.price_from} ₽
          </p>
        </div>

        {/* Check Icon */}
        {isSelected && (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="w-6 h-6 rounded-full bg-amber-400 flex items-center justify-center flex-shrink-0"
          >
            <span className="text-black text-sm font-bold">✓</span>
          </motion.div>
        )}
      </div>
    </motion.button>
  );
};

