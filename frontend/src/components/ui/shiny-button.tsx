import React from "react"
import { motion, HTMLMotionProps } from "framer-motion"
import { cn } from "../../lib/utils"

interface ShinyButtonProps extends HTMLMotionProps<"button"> {
  children: React.ReactNode
  fullWidth?: boolean
  variant?: "primary" | "secondary"
}

export const ShinyButton = React.forwardRef<HTMLButtonElement, ShinyButtonProps>(
  ({ children, className, fullWidth, variant = "primary", disabled, ...props }, ref) => {
    return (
      <motion.button
        ref={ref}
        whileTap={!disabled ? { scale: 0.98 } : {}}
        className={cn(
          "relative group overflow-hidden rounded-xl font-medium transition-all duration-300 select-none",
          // Base sizes
          "h-[50px] sm:h-[56px] text-[15px] sm:text-[17px] tracking-wide",
          // Width
          fullWidth ? "w-full" : "w-auto px-8",
          // Variants
          variant === "primary" 
            ? "bg-[#1A1A1A] text-white border border-white/10 hover:border-[#d4af37]/50 shadow-[0_2px_10px_rgba(0,0,0,0.2)]" 
            : "bg-transparent text-white/70 border border-white/5 hover:bg-white/5 hover:text-white",
          // Disabled state
          disabled && "opacity-50 cursor-not-allowed grayscale",
          className
        )}
        disabled={disabled}
        {...props}
      >
        {/* Subtle Gold Glow for Primary */}
        {variant === "primary" && !disabled && (
          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-[#d4af37]/10 via-transparent to-transparent" />
        )}

        {/* Shine Effect */}
        {variant === "primary" && !disabled && (
          <div className="absolute inset-0 -translate-x-full group-hover:animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/5 to-transparent z-0" />
        )}

        <span className={cn(
          "relative z-10 flex items-center justify-center gap-2",
          variant === "primary" ? "text-white" : "text-white/80"
        )}>
          {children}
        </span>
      </motion.button>
    )
  }
)

ShinyButton.displayName = "ShinyButton"

