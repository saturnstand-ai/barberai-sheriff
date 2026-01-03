import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { type LucideIcon } from "lucide-react"

type NavKey = string

interface NavItem {
  key: NavKey
  name: string
  icon: LucideIcon
}

interface NavBarProps {
  items: NavItem[]
  className?: string
  value: NavKey
  onChange: (key: NavKey) => void
}

export function TubelightTabs({ 
  items, 
  className = "", 
  value, 
  onChange 
}: NavBarProps) {
  const [activeTab, setActiveTab] = useState<NavKey>(value)
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    setActiveTab(value)
  }, [value])

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768)
    checkMobile()
    window.addEventListener("resize", checkMobile)
    return () => window.removeEventListener("resize", checkMobile)
  }, [])

  return (
    <div className={`w-full ${className}`}>
      <div 
        className="flex items-center justify-between gap-1 py-2 px-2 rounded-full border border-white/10 shadow-[0_4px_20px_rgba(0,0,0,0.4)]"
        style={{
          background: 'rgba(10, 10, 10, 0.95)',
          backdropFilter: 'blur(20px)',
        }}
      >
        {items.map((item) => {
          const Icon = item.icon
          const isActive = activeTab === item.key

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onChange(item.key)}
              className="relative flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-full transition-colors outline-none select-none"
            >
              {/* Tubelight glow effect */}
              {isActive && (
                <motion.div
                  layoutId="tubelight-tab"
                  className="absolute inset-0 rounded-full"
                  style={{
                    background: 'rgba(212, 175, 55, 0.08)',
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 400,
                    damping: 30,
                  }}
                >
                  {/* Top glow bar - matched to Navbar style */}
                  <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-[#d4af37]">
                    <div className="absolute inset-0 rounded-full blur-[2px] bg-[#d4af37]" />
                    <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-12 h-4 rounded-full blur-md bg-[#d4af37]/20" />
                  </div>
                </motion.div>
              )}

              <motion.div
                animate={{
                  color: isActive ? '#d4af37' : '#888888',
                }}
                className="relative z-10 flex items-center gap-2"
                style={{
                  filter: isActive ? 'drop-shadow(0 0 8px rgba(212, 175, 55, 0.5))' : 'none',
                }}
              >
                <Icon size={18} strokeWidth={2} />
                <span className={`text-sm font-medium transition-opacity duration-300 ${isMobile ? (isActive ? "block" : "hidden") : "block"}`}>
                  {item.name}
                </span>
              </motion.div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

