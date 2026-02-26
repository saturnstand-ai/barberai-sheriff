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

  const easing: [number, number, number, number] = [0.25, 0.1, 0.25, 1]

  return (
    <div className={`w-full ${className}`}>
      <div 
        className="segment-track flex items-center gap-1 p-1 rounded-2xl relative overflow-hidden"
      >
        <div className="absolute inset-x-2 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/14 to-transparent pointer-events-none" />
        {items.map((item) => {
          const Icon = item.icon
          const isActive = activeTab === item.key

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onChange(item.key)}
              className="relative flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl transition-all duration-200 outline-none select-none"
              style={{
                color: isActive ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.7)',
              }}
            >
              {isActive && (
                <motion.div
                  layoutId="segmented-highlight"
                  className="absolute inset-0 rounded-xl segment-thumb"
                  transition={{
                    duration: 0.4,
                    ease: easing,
                    delay: 0.08,
                  }}
                >
                  <div className="absolute inset-x-1 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                </motion.div>
              )}

              <motion.div
                animate={{
                  y: isActive ? -0.3 : 0,
                  scale: isActive ? 0.99 : 0.985,
                }}
                transition={{ duration: 0.4, ease: easing, delay: 0.08 }}
                className="relative z-10 flex items-center gap-2"
                style={{
                  textShadow: isActive ? '0 1px 2px rgba(0,0,0,0.35)' : '0 1px 1px rgba(0,0,0,0.25)',
                }}
              >
                <Icon size={18} strokeWidth={1.6} />
                <span className={`text-sm font-medium transition-opacity duration-200 ${isMobile ? (isActive ? "block" : "hidden") : "block"}`}>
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

