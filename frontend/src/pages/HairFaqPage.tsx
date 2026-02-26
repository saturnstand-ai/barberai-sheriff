import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { apiClient } from '../api/client';
import { hapticFeedback, isTelegramWebApp, getTelegramUser } from '../utils/telegram';
import type { HairFaqRequest, FaceShape, HairType, ChatMessage } from '../types';
import { AiChatInput } from '../components/ui/AiChatInput';
import { shopProducts } from '../data/shopProducts';

interface HairFaqPageProps {
  initialFaceShape?: FaceShape;
  initialHairType?: HairType;
}

export const HairFaqPage: React.FC<HairFaqPageProps> = ({
  initialFaceShape,
  initialHairType,
}) => {
  const user = getTelegramUser();
  const userId = user?.id?.toString() || 'guest';
  
  const [sessionId] = useState(() => {
    const existing = sessionStorage.getItem('faq_session_id');
    if (existing) return existing;
    const newSessionId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    sessionStorage.setItem('faq_session_id', newSessionId);
    return newSessionId;
  });
  
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const stored = localStorage.getItem(`faq_messages_${userId}`);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error('Failed to load messages from localStorage:', error);
      return [];
    }
  });
  
  const [isLoading, setIsLoading] = useState(false);
  const [attachedImages, setAttachedImages] = useState<File[]>([]);
  const [imagePreviewUrls, setImagePreviewUrls] = useState<string[]>([]);
  const [faceShapeAnalysis, setFaceShapeAnalysis] = useState<string | null>(() => {
    try {
      return localStorage.getItem(`face_shape_${userId}`);
    } catch (error) {
      return null;
    }
  });
  const [faceShapeDetails, setFaceShapeDetails] = useState<{ shape: string; confidence: number; tips: string; recommendedStyles: string[]; } | null>(null);
  const [, setIsAnalyzingFace] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    try {
      localStorage.setItem(`faq_messages_${userId}`, JSON.stringify(messages));
    } catch (error) {
      console.error('Failed to save messages to localStorage:', error);
    }
  }, [messages, userId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleImageAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const newFiles = Array.from(files).slice(0, 3 - attachedImages.length);
    if (newFiles.length === 0) {
      toast.error('Максимум 3 фото');
      return;
    }
    const newPreviews: string[] = [];
    newFiles.forEach(file => {
      const reader = new FileReader();
      reader.onloadend = () => {
        newPreviews.push(reader.result as string);
        if (newPreviews.length === newFiles.length) {
          setImagePreviewUrls(prev => [...prev, ...newPreviews]);
        }
      };
      reader.onerror = () => {
        if (isTelegramWebApp()) hapticFeedback('medium');
        setMessages((prev) => prev.filter(m => m.role !== 'assistant-thinking'));
      };
      reader.readAsDataURL(file);
    });
    setAttachedImages(prev => [...prev, ...newFiles]);
    hapticFeedback('light');
    e.target.value = '';
  };
  
  const handleRemoveImage = (index: number) => {
    setAttachedImages(prev => prev.filter((_, i) => i !== index));
    setImagePreviewUrls(prev => prev.filter((_, i) => i !== index));
  };

  const clearMemory = async () => {
    if (!userId) return;
    try {
      await apiClient.clearFaqMemory(userId);
      setMessages([]);
      setFaceShapeAnalysis(null);
      localStorage.removeItem(`faq_messages_${userId}`);
      localStorage.removeItem(`face_shape_${userId}`);
      toast.success('Память очищена');
      hapticFeedback('medium');
    } catch (error) {
      console.error('Error clearing memory:', error);
      toast.error('Ошибка очистки');
    }
  };

  const handleSend = async (question: string) => {
    if (!question.trim() && attachedImages.length === 0) return;
    if (isLoading) return;
    const hasImages = attachedImages.length > 0;
    const userMessage: ChatMessage = { id: `user-${Date.now()}`, role: 'user', text: question || (hasImages ? '📷 Фото для анализа' : ''), createdAt: Date.now(), images: hasImages ? imagePreviewUrls : undefined };
    const thinkingMessage: ChatMessage = { id: `thinking-${Date.now()}`, role: 'assistant-thinking', text: '', createdAt: Date.now() };
    setMessages((prev) => [...prev, userMessage, thinkingMessage]);
    setIsLoading(true);
    if (isTelegramWebApp()) hapticFeedback('medium');
    const imagesToSend = [...attachedImages];
    setAttachedImages([]);
    setImagePreviewUrls([]);
    try {
      let response;
      const recentMessages = messages.slice(-16).map(m => ({ role: m.role, content: m.text }));
      const shopContext = shopProducts.map(p => `${p.name} (${p.category}): ${p.description} - от ${p.priceFrom}₽`).join('\n');
      if (hasImages) {
        response = await apiClient.askHairFaqWithImages({ question: `${question}\n\nКонтекст диалога: ${JSON.stringify(recentMessages)}\n\nДоступные товары в магазине:\n${shopContext}${faceShapeAnalysis ? `\n\nИзвестная форма лица: ${faceShapeAnalysis}` : ''}`, face_shape: initialFaceShape || (faceShapeAnalysis as FaceShape | undefined), hair_type: initialHairType, user_id: userId, session_id: sessionId, images: imagesToSend });
        if (imagesToSend.length > 0 && !faceShapeDetails) {
          try {
            setIsAnalyzingFace(true);
            const faceResult = await apiClient.detectFaceShape(imagesToSend[0]);
            setFaceShapeDetails({ shape: faceResult.face_shape, confidence: faceResult.confidence, tips: faceResult.tips, recommendedStyles: faceResult.recommended_style_ids });
            setFaceShapeAnalysis(faceResult.face_shape);
            localStorage.setItem(`face_shape_${userId}`, faceResult.face_shape);
          } catch (error) {
            console.error('[FAQ] Face shape detection failed:', error);
          } finally {
            setIsAnalyzingFace(false);
          }
        }
      } else {
        const payload: HairFaqRequest = { question: `${question}\n\nКонтекст диалога: ${JSON.stringify(recentMessages)}\n\nДоступные товары в магазине:\n${shopContext}${faceShapeAnalysis ? `\n\nИзвестная форма лица: ${faceShapeAnalysis}` : ''}`, face_shape: initialFaceShape || (faceShapeAnalysis as FaceShape | undefined), hair_type: initialHairType, user_id: userId, session_id: sessionId };
        response = await apiClient.askHairFaq(payload);
      }
      const assistantMessage: ChatMessage = { id: `assistant-${Date.now()}`, role: 'assistant', text: response.answer, createdAt: Date.now() };
      setMessages((prev) => { const withoutThinking = prev.filter(m => m.role !== 'assistant-thinking'); return [...withoutThinking, assistantMessage]; });
    } catch (error: unknown) {
      console.error('[FAQ] Error asking FAQ:', error);
      const err = error as { detail?: string; message?: string; status?: number };
      let userMessage = 'Извините, что-то пошло не так. Попробуйте позже.';
      let toastMessage = err?.detail || err?.message || 'Ошибка при получении ответа';
      if (toastMessage) toast.error(toastMessage);
      const errorMessage: ChatMessage = { id: `error-${Date.now()}`, role: 'assistant', text: userMessage, createdAt: Date.now() };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full" style={{ background: 'rgba(255,255,255,0.02)' }}>
      {messages.length > 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center justify-end px-4 py-2">
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={clearMemory} className="text-xs text-white/40 hover:text-white/70 transition-colors">
            Очистить
          </motion.button>
        </motion.div>
      )}
      <div className="flex-1 overflow-y-auto px-4 pb-4 hide-scrollbar">
        <AnimatePresence initial={false}>
          {messages.map((message) => (
            <motion.div key={message.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }} className={`flex mb-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {message.role === 'assistant-thinking' ? (
                <div className="max-w-[85%] px-4 py-3 rounded-[20px_20px_20px_4px] flex items-center gap-1.5" style={{ background: 'rgba(255,255,255,0.04)', backdropFilter: 'blur(30px) saturate(100%)', WebkitBackdropFilter: 'blur(30px) saturate(100%)', boxShadow: '0 0.5px 1px rgba(0,0,0,0.06)' }}>
                  <motion.span animate={{ opacity: [0.3, 0.8, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0, ease: 'easeInOut' }} className="w-1.5 h-1.5 bg-white/50 rounded-full" />
                  <motion.span animate={{ opacity: [0.3, 0.8, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0.2, ease: 'easeInOut' }} className="w-1.5 h-1.5 bg-white/50 rounded-full" />
                  <motion.span animate={{ opacity: [0.3, 0.8, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0.4, ease: 'easeInOut' }} className="w-1.5 h-1.5 bg-white/50 rounded-full" />
                </div>
              ) : (
                <div className={`max-w-[85%] px-4 py-3 text-[15px] leading-relaxed ${message.role === 'user' ? 'text-black rounded-[20px_20px_4px_20px] font-normal' : 'text-white/95 rounded-[20px_20px_20px_4px]'}`} style={{ background: message.role === 'user' ? 'linear-gradient(145deg, rgba(255,255,255,0.95) 0%, rgba(240,240,242,0.92) 100%)' : 'rgba(255,255,255,0.04)', backdropFilter: message.role === 'user' ? 'none' : 'blur(30px) saturate(100%)', WebkitBackdropFilter: message.role === 'user' ? 'none' : 'blur(30px) saturate(100%)', border: 'none', boxShadow: message.role === 'user' ? '0 1px 2px rgba(0,0,0,0.08)' : '0 0.5px 1px rgba(0,0,0,0.08)' }}>
                  {message.role === 'user' && message.images && message.images.length > 0 && (
                    <div className="flex gap-2 mb-2">
                      {message.images.map((url, idx) => (
                        <img key={idx} src={url} alt={`Attached ${idx + 1}`} className="w-16 h-16 object-cover rounded-lg" style={{ border: '1px solid rgba(0,0,0,0.1)' }} />
                      ))}
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">{message.text}</p>
                  {message.role === 'assistant' && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="mt-3 flex flex-wrap gap-3 pt-2" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                      <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={() => { hapticFeedback('light'); window.open('https://n1689603.yclients.com/', '_blank', 'noopener,noreferrer'); }} className="text-[10px] font-medium uppercase tracking-wider text-white/60 hover:text-white/90 transition-all duration-200">Записаться</motion.button>
                      <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={() => { hapticFeedback('light'); window.dispatchEvent(new CustomEvent('openShop')); }} className="text-[10px] font-medium uppercase tracking-wider text-white/60 hover:text-white/90 transition-all duration-200">Средства</motion.button>
                    </motion.div>
                  )}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        <div ref={messagesEndRef} />
      </div>
      <input ref={fileInputRef} type="file" accept="image/*" capture="environment" multiple onChange={handleImageAttach} className="sr-only" style={{ position: 'absolute', left: '-9999px' }} />
      <div className="px-4 pb-4">
        <AiChatInput onSend={handleSend} isLoading={isLoading} placeholder="Ваш вопрос..." allowImageAttach={true} onImageAttach={() => fileInputRef.current?.click()} attachedImagesCount={attachedImages.length} imagePreviewUrls={imagePreviewUrls} onRemoveImage={handleRemoveImage} />
      </div>
    </div>
  );
};
