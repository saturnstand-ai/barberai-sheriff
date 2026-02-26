import React from 'react';
import { motion, type MotionProps } from 'framer-motion';
import { Star } from 'lucide-react';

type StarButtonProps = Omit<React.ComponentProps<typeof motion.button>, 'whileHover' | 'whileTap' | 'transition'> & {
  children?: React.ReactNode;
};

export const StarButton: React.FC<StarButtonProps> = ({ children, className = '', ...props }) => {
  const easing: [number, number, number, number] = [0.25, 0.1, 0.25, 1];

  return (
    <motion.button
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.96, transition: { duration: 0.12, ease: easing } }}
      transition={{ duration: 0.18, ease: easing }}
      className={`
        group relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl
        text-sm font-medium text-white
        border border-white/12
        bg-[linear-gradient(145deg,#0E0E0E_0%,#141414_100%)]
        shadow-[inset_0_1px_0_rgba(255,255,255,0.05),inset_0_-1px_0_rgba(0,0,0,0.3),0_4px_12px_rgba(0,0,0,0.35)]
        transition-all
        ${className}
      `}
      style={{
        textShadow: '0 1px 2px rgba(0,0,0,0.35)',
      }}
      {...(props as MotionProps)}
    >
      <div
        className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none"
        style={{
          background: 'radial-gradient(circle at 50% 20%, rgba(255,255,255,0.08) 0%, transparent 55%)',
        }}
      />
      <div
        className="relative flex items-center justify-center w-8 h-8 rounded-lg"
        style={{
          background: 'linear-gradient(140deg, rgba(201,162,77,0.14), rgba(201,162,77,0.06))',
          border: '1px solid rgba(201,162,77,0.18)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08), 0 2px 6px rgba(0,0,0,0.25)',
          color: 'rgba(201,162,77,0.9)',
        }}
      >
        <Star size={16} strokeWidth={1.6} />
      </div>
      <span className="relative z-10">{children}</span>
    </motion.button>
  );
};
