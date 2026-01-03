import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowUp, Loader2 } from "lucide-react"
import { cn } from "../../lib/utils"

// Quick questions - no slash commands
const QUICK_QUESTIONS = [
  "Как определить форму лица?",
  "Как понять свой тип волос?",
  "Какая стрижка подойдёт при круглом лице?",
  "Уход за кудрявыми волосами",
]

export interface AnimatedAIChatProps {
  onSend: (message: string) => Promise<void> | void
  isLoading?: boolean
  className?: string
}

interface UseAutoResizeTextareaProps {
  maxHeight?: number
  minHeight?: number
}

function useAutoResizeTextarea({
  maxHeight = 120,
  minHeight = 48,
}: UseAutoResizeTextareaProps = {}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const adjustHeight = useCallback(
    (reset?: boolean) => {
      const textarea = textareaRef.current
      if (!textarea) return

      if (reset) {
        textarea.style.height = `${minHeight}px`
        return
      }

      textarea.style.height = `${minHeight}px`
      const scrollHeight = textarea.scrollHeight
      const newHeight = Math.min(Math.max(scrollHeight, minHeight), maxHeight)
      textarea.style.height = `${newHeight}px`
    },
    [maxHeight, minHeight]
  )

  useEffect(() => {
    const textarea = textareaRef.current
    if (textarea) {
      textarea.style.height = `${minHeight}px`
    }
  }, [minHeight])

  return { textareaRef, adjustHeight }
}

export function AnimatedAIChat({
  onSend,
  isLoading = false,
  className,
}: AnimatedAIChatProps) {
  const [value, setValue] = useState("")
  const [isTyping, setIsTyping] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(true)
  const [, startTransition] = useTransition()
  const { textareaRef, adjustHeight } = useAutoResizeTextarea({
    minHeight: 48,
    maxHeight: 120,
  })

  const handleSendMessage = async () => {
    const messageToSend = value.trim()
    if (!messageToSend) return

    setIsTyping(true)
    setShowSuggestions(false)
    setValue("")
    adjustHeight(true)

    startTransition(() => {
      const result = onSend(messageToSend)
      if (result && typeof result.then === "function") {
        result.finally(() => {
          setIsTyping(false)
        })
      } else {
        setIsTyping(false)
      }
    })
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  // Quick question - send immediately
  const handleQuickQuestion = (question: string) => {
    setShowSuggestions(false)
    setIsTyping(true)
    
    startTransition(() => {
      const result = onSend(question)
      if (result && typeof result.then === "function") {
        result.finally(() => {
          setIsTyping(false)
        })
      } else {
        setIsTyping(false)
      }
    })
  }

  const showLoading = isTyping || isLoading

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center space-y-1 mb-6"
      >
        <h2 className="text-xl font-bold text-white">AI консультация</h2>
        <p className="text-xs text-sheriff-text-secondary">
          Задайте вопрос барберу Sheriff
        </p>
      </motion.div>

      {/* Quick Questions - clean pills, no commands */}
      <AnimatePresence>
        {showSuggestions && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mb-6"
          >
            <div className="flex flex-wrap gap-2 justify-center">
              {QUICK_QUESTIONS.map((q, i) => (
                <motion.button
                  key={i}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  whileHover={{ scale: 1.03, y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleQuickQuestion(q)}
                  className="px-4 py-2.5 rounded-full bg-sheriff-bg-elevated/80 border border-sheriff-border text-sheriff-text-secondary text-xs font-medium hover:border-sheriff-accent/40 hover:bg-sheriff-accent/5 hover:text-white transition-all duration-200"
                >
                  {q}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Input Area - Clean and minimal */}
      <div className="relative">
        {/* Subtle background glow */}
        <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
          <motion.div
            animate={{
              scale: [1, 1.15, 1],
              opacity: [0.1, 0.18, 0.1],
            }}
            transition={{
              duration: 6,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            className="absolute -top-8 -left-8 w-32 h-32 rounded-full bg-amber-400/15 blur-3xl"
          />
          <motion.div
            animate={{
              scale: [1.1, 1, 1.1],
              opacity: [0.08, 0.15, 0.08],
            }}
            transition={{
              duration: 8,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 1,
            }}
            className="absolute -bottom-8 -right-8 w-32 h-32 rounded-full bg-yellow-400/10 blur-3xl"
          />
        </div>

        <div className="relative z-10 bg-sheriff-bg-elevated/90 backdrop-blur-xl rounded-2xl border border-sheriff-border shadow-xl">
          {/* Textarea + Send button */}
          <div className="flex items-end gap-2 p-3">
            {/* Input */}
            <div className="flex-1">
              <textarea
                ref={textareaRef}
                value={value}
                onChange={(e) => {
                  setValue(e.target.value)
                  adjustHeight()
                }}
                onKeyDown={handleKeyDown}
                placeholder="Задайте вопрос о стрижке, уходе или стиле..."
                disabled={showLoading}
                className="w-full bg-transparent text-white placeholder:text-sheriff-muted/50 text-sm leading-relaxed focus:outline-none py-2 px-1"
                style={{ 
                  minHeight: "48px", 
                  maxHeight: "120px",
                  resize: "none",
                  overflow: "hidden",
                }}
                rows={1}
              />
            </div>

            {/* Send button */}
            <motion.button
              whileHover={!showLoading && value.trim() ? { scale: 1.05 } : {}}
              whileTap={!showLoading && value.trim() ? { scale: 0.95 } : {}}
              onClick={handleSendMessage}
              disabled={showLoading || !value.trim()}
              className={cn(
                "flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200",
                value.trim()
                  ? "bg-sheriff-accent text-black shadow-lg shadow-sheriff-accent/30"
                  : "bg-white/5 text-sheriff-muted"
              )}
            >
              {showLoading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <ArrowUp size={18} />
              )}
            </motion.button>
          </div>

          {/* Typing indicator */}
          <AnimatePresence>
            {showLoading && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="px-4 pb-3"
              >
                <div className="flex items-center gap-2 text-xs text-sheriff-accent">
                  <span>💈 Барбер думает</span>
                  <div className="flex gap-1">
                    <motion.span
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 1, repeat: Infinity, delay: 0 }}
                      className="w-1.5 h-1.5 bg-sheriff-accent rounded-full"
                    />
                    <motion.span
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 1, repeat: Infinity, delay: 0.2 }}
                      className="w-1.5 h-1.5 bg-sheriff-accent rounded-full"
                    />
                    <motion.span
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 1, repeat: Infinity, delay: 0.4 }}
                      className="w-1.5 h-1.5 bg-sheriff-accent rounded-full"
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

