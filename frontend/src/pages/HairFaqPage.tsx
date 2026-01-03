import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { apiClient } from '../api/client';
import { hapticFeedback, isTelegramWebApp, getTelegramUser } from '../utils/telegram';
import type { HairFaqRequest, FaceShape, HairType, ChatMessage } from '../types';
import { AnimatedAIChat } from '../components/ui/animated-ai-chat';
import { shopProducts } from '../data/shopProducts';

interface HairFaqPageProps {
  initialFaceShape?: FaceShape;
  initialHairType?: HairType;
}

export const HairFaqPage: React.FC<HairFaqPageProps> = ({
  initialFaceShape,
  initialHairType,
}) => {
  // Получаем user_id для памяти
  const user = getTelegramUser();
  const userId = user?.id?.toString() || 'guest';
  
  // Генерируем session_id для памяти диалога (один раз при монтировании)
  const [sessionId] = useState(() => {
    // Проверяем sessionStorage на существующий session_id
    const existing = sessionStorage.getItem('faq_session_id');
    if (existing) return existing;
    
    // Генерируем новый session_id
    const newSessionId = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    sessionStorage.setItem('faq_session_id', newSessionId);
    return newSessionId;
  });
  
  // Load messages from localStorage on mount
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
  const [faceShapeDetails, setFaceShapeDetails] = useState<{
    shape: string;
    confidence: number;
    tips: string;
    recommendedStyles: string[];
  } | null>(null);
  const [isAnalyzingFace, setIsAnalyzingFace] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Save messages to localStorage whenever they change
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

  // Debug mode
  const isDebug = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === '1';
  
  // Обработка прикрепления изображений
  const handleImageAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isDebug) console.log('[FAQ] handleImageAttach triggered');
    const files = e.target.files;
    if (!files) {
      if (isDebug) console.log('[FAQ] No files selected');
      return;
    }
    
    if (isDebug) console.log('[FAQ] Files selected:', files.length);
    
    const newFiles = Array.from(files).slice(0, 3 - attachedImages.length);
    if (newFiles.length === 0) {
      if (isDebug) console.log('[FAQ] Max images reached');
      toast.error('Вы уже добавили максимум фото (3 шт).\nЭтого достаточно для анализа.');
      return;
    }
    
    // Создаём превью
    const newPreviews: string[] = [];
    newFiles.forEach(file => {
      if (isDebug) console.log('[FAQ] Processing file:', file.name, file.size);
      const reader = new FileReader();
      reader.onloadend = () => {
        newPreviews.push(reader.result as string);
        if (newPreviews.length === newFiles.length) {
          setImagePreviewUrls(prev => [...prev, ...newPreviews]);
          if (isDebug) console.log('[FAQ] Previews set:', newPreviews.length);
        }
      };
      reader.onerror = () => {
        if (isDebug) console.error('[FAQ] FileReader error');
        toast.error('Возникла сложность с чтением этого файла.\nПопробуйте выбрать другой.');
      };
      reader.readAsDataURL(file);
    });
    
    setAttachedImages(prev => [...prev, ...newFiles]);
    hapticFeedback('light');
    
    // Reset input value to allow re-selecting same file
    e.target.value = '';
  };
  
  // Synchronous click handler for Telegram WebView compatibility
  const triggerFileInput = () => {
    if (isDebug) console.log('[FAQ] triggerFileInput called');
    if (fileInputRef.current) {
      // Synchronous click - critical for Telegram WebView
      fileInputRef.current.click();
      if (isDebug) console.log('[FAQ] fileInput.click() called');
    } else {
      if (isDebug) console.error('[FAQ] fileInputRef is null');
      toast.error('Не получается открыть галерею.\nПопробуйте обновить страницу.');
    }
  };

  const removeImage = (index: number) => {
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
      toast.error('Сейчас не получается очистить историю.\nПопробуйте чуть позже.');
    }
  };

  const handleSend = async (question: string) => {
    if (isDebug) console.log('[FAQ] handleSend called, question:', question.substring(0, 50));
    if (!question.trim() && attachedImages.length === 0) {
      if (isDebug) console.log('[FAQ] Empty message, skipping');
      return;
    }
    if (isLoading) {
      if (isDebug) console.log('[FAQ] Already loading, skipping');
      return;
    }

    const hasImages = attachedImages.length > 0;
    if (isDebug) console.log('[FAQ] hasImages:', hasImages, 'count:', attachedImages.length);
    
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: question || (hasImages ? '📷 Фото для анализа' : ''),
      createdAt: Date.now(),
      images: hasImages ? imagePreviewUrls : undefined,
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);
    if (isTelegramWebApp()) hapticFeedback('medium');

    // Сохраняем и очищаем прикреплённые изображения
    const imagesToSend = [...attachedImages];
    setAttachedImages([]);
    setImagePreviewUrls([]);
    
    if (isDebug) console.log('[FAQ] Sending request, images:', imagesToSend.length);

    try {
      let response;
      
      // Build context with recent messages (last 10-16 messages)
      const recentMessages = messages.slice(-16).map(m => ({
        role: m.role,
        content: m.text
      }));
      
      // Add shop catalog to context for assistant knowledge
      const shopContext = shopProducts.map(p => 
        `${p.name} (${p.category}): ${p.description} - от ${p.priceFrom}₽`
      ).join('\n');
      
      if (hasImages) {
        if (isDebug) console.log('[FAQ] Calling askHairFaqWithImages endpoint');
        
        // Используем endpoint с изображениями для анализа лица
        response = await apiClient.askHairFaqWithImages({
          question: `${question}\n\nКонтекст диалога: ${JSON.stringify(recentMessages)}\n\nДоступные товары в магазине:\n${shopContext}${faceShapeAnalysis ? `\n\nИзвестная форма лица: ${faceShapeAnalysis}` : ''}`,
          face_shape: initialFaceShape || (faceShapeAnalysis as FaceShape | undefined),
          hair_type: initialHairType,
          user_id: userId,
          session_id: sessionId,
          images: imagesToSend,
        });
        
        if (isDebug) console.log('[FAQ] Response received successfully');
        
        // Try to detect face shape automatically if images provided
        if (imagesToSend.length > 0 && !faceShapeDetails) {
          try {
            setIsAnalyzingFace(true);
            const faceResult = await apiClient.detectFaceShape(imagesToSend[0]);
            setFaceShapeDetails({
              shape: faceResult.face_shape,
              confidence: faceResult.confidence,
              tips: faceResult.tips,
              recommendedStyles: faceResult.recommended_style_ids,
            });
            setFaceShapeAnalysis(faceResult.face_shape);
            localStorage.setItem(`face_shape_${userId}`, faceResult.face_shape);
            if (isDebug) console.log('[FAQ] Face shape detected:', faceResult.face_shape);
          } catch (error) {
            console.error('[FAQ] Face shape detection failed:', error);
          } finally {
            setIsAnalyzingFace(false);
          }
        }
        
        // Try to extract face shape from response text as fallback
        const faceShapeMatch = response.answer.match(/форма лица[:\s]*(овальное|круглое|квадратное|сердцевидное|ромб|прямоугольное|треугольное|треугольное|грушевидное)/i);
        if (faceShapeMatch && faceShapeMatch[1] && !faceShapeDetails) {
          const detectedShape = faceShapeMatch[1].toLowerCase();
          setFaceShapeAnalysis(detectedShape);
          localStorage.setItem(`face_shape_${userId}`, detectedShape);
        }
      } else {
        // Обычный текстовый запрос с памятью и знанием магазина
        const payload: HairFaqRequest = {
          question: `${question}\n\nКонтекст диалога: ${JSON.stringify(recentMessages)}\n\nДоступные товары в магазине:\n${shopContext}${faceShapeAnalysis ? `\n\nИзвестная форма лица: ${faceShapeAnalysis}` : ''}`,
          face_shape: initialFaceShape || (faceShapeAnalysis as FaceShape | undefined),
          hair_type: initialHairType,
          user_id: userId,
          session_id: sessionId,
        };
        response = await apiClient.askHairFaq(payload);
      }

      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: response.answer,
        createdAt: Date.now(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error: unknown) {
      console.error('[FAQ] Error asking FAQ:', error);
      const err = error as { detail?: string; message?: string; status?: number; config?: { url?: string; baseURL?: string } };
      
      // Always log error details for debugging
      console.error('[FAQ] Error details:', {
        status: err?.status,
        detail: err?.detail,
        message: err?.message,
        url: err?.config?.url,
        baseURL: err?.config?.baseURL,
        hasImages: hasImages,
        imageCount: imagesToSend.length
      });
      
      let userMessage = 'Извините, что-то пошло не так. Попробуйте позже.';
      let toastMessage = '';
      
      // Better error messages based on status
      if (err?.status === 404) {
        userMessage = 'Сервис анализа фото временно недоступен. Попробуйте позже или напишите текстовый вопрос.';
        toastMessage = `Endpoint не найден (404): ${err?.config?.url || '/faq/ask-with-images'}`;
        console.error('[FAQ] 404 Error - Check if backend is running and endpoint exists');
      } else if (err?.status === 500) {
        userMessage = 'Ошибка сервера при обработке фото. Попробуйте другое фото или задайте вопрос текстом.';
        toastMessage = 'Ошибка сервера (500)';
      } else if (err?.status === 413) {
        userMessage = 'Фото слишком большое. Попробуйте фото меньшего размера (макс. 5 МБ).';
        toastMessage = 'Файл слишком большой (413)';
      } else if (err?.status === 0 || err?.message?.includes('Network Error')) {
        userMessage = 'Нет соединения с сервером. Проверьте интернет-подключение.';
        toastMessage = 'Ошибка сети';
        console.error('[FAQ] Network error - check if API server is accessible');
      } else {
        toastMessage = err?.detail || err?.message || 'Ошибка при получении ответа';
      }
      
      if (toastMessage) {
        toast.error(toastMessage);
      }

      const errorMessage: ChatMessage = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        text: userMessage,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  // Show chat input if no messages yet
  if (messages.length === 0) {
    return (
      <div className="flex flex-col h-full pb-8">
        <AnimatedAIChat 
          onSend={handleSend} 
          isLoading={isLoading}
        />
      </div>
    );
  }

  // Show messages + input at bottom
  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between mb-4"
      >
        <div className="text-center flex-1">
          <h2 className="text-xl font-bold text-white">AI консультация</h2>
          <p className="text-xs text-sheriff-text-secondary">Задайте вопрос барберу Sheriff</p>
        </div>
        {messages.length > 0 && (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={clearMemory}
            className="p-2 text-sheriff-muted hover:text-sheriff-accent transition-colors"
            title="Очистить память"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </motion.button>
        )}
      </motion.div>

      {/* Face Shape Analysis Card */}
      {faceShapeDetails && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 p-4 rounded-xl bg-gradient-to-br from-sheriff-accent/10 to-amber-500/10 border border-sheriff-accent/30"
        >
          <div className="flex items-start gap-3">
            <div className="text-3xl">👤</div>
            <div className="flex-1">
              <h3 className="text-sm font-bold text-sheriff-accent mb-1">
                Форма лица: {faceShapeDetails.shape}
              </h3>
              <p className="text-xs text-sheriff-text-secondary mb-2">
                Уверенность: {Math.round(faceShapeDetails.confidence * 100)}%
              </p>
              <p className="text-xs text-white/80 leading-relaxed">
                {faceShapeDetails.tips}
              </p>
              {faceShapeDetails.recommendedStyles.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {faceShapeDetails.recommendedStyles.slice(0, 3).map((styleId) => (
                    <span
                      key={styleId}
                      className="text-[10px] px-2 py-1 rounded-full bg-sheriff-accent/20 text-sheriff-accent"
                    >
                      {styleId.replace('_', ' ')}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto space-y-4 mb-4 px-1 pb-2 hide-scrollbar">
        <AnimatePresence initial={false}>
          {messages.map((message, index) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.25, delay: index === messages.length - 1 ? 0.1 : 0 }}
              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] px-4 py-3 text-sm leading-relaxed shadow-xl ${message.role === 'user'
                  ? 'bg-gradient-to-br from-sheriff-accent to-amber-500 text-black rounded-[18px_18px_4px_18px] font-medium'
                  : 'bg-sheriff-bg-elevated text-white rounded-[18px_18px_18px_4px] border border-sheriff-border'
                  }`}
              >
                {/* User attached images */}
                {message.role === 'user' && message.images && message.images.length > 0 && (
                  <div className="flex gap-2 mb-2">
                    {message.images.map((url, idx) => (
                      <img 
                        key={idx} 
                        src={url} 
                        alt={`Attached ${idx + 1}`} 
                        className="w-16 h-16 object-cover rounded-lg border border-black/20"
                      />
                    ))}
                  </div>
                )}
                <p className="whitespace-pre-wrap">{message.text}</p>

                {/* CTA Buttons for Assistant Messages */}
                {message.role === 'assistant' && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.3 }}
                    className="mt-3 flex flex-wrap gap-3 pt-2 border-t border-white/10"
                  >
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => {
                        hapticFeedback('light');
                        window.open('https://n1689603.yclients.com/', '_blank', 'noopener,noreferrer');
                      }}
                      className="text-[10px] font-bold uppercase tracking-wider text-sheriff-accent hover:text-amber-300 transition-colors flex items-center gap-1"
                    >
                      <span>📅</span> Записаться
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => {
                        hapticFeedback('light');
                        window.dispatchEvent(new CustomEvent('openShop'));
                      }}
                      className="text-[10px] font-bold uppercase tracking-wider text-sheriff-accent hover:text-amber-300 transition-colors flex items-center gap-1"
                    >
                      <span>🛒</span> Средства
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => {
                        hapticFeedback('light');
                        const shareText = encodeURIComponent(`💈 Совет от AI-барбера Sheriff:\n\n${message.text.substring(0, 200)}...\n\n🔗 Попробуй сам: https://t.me/sheriff_barber_bot`);
                        if (isTelegramWebApp() && (window as any).Telegram?.WebApp) {
                          (window as any).Telegram.WebApp.openTelegramLink(`https://t.me/share/url?url=https://t.me/sheriff_barber_bot&text=${shareText}`);
                        } else {
                          window.open(`https://t.me/share/url?url=https://t.me/sheriff_barber_bot&text=${shareText}`, '_blank');
                        }
                      }}
                      className="text-[10px] font-bold uppercase tracking-wider text-sheriff-accent hover:text-amber-300 transition-colors flex items-center gap-1"
                    >
                      <span>📤</span> Поделиться
                    </motion.button>
                  </motion.div>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Face Analysis Indicator */}
        <AnimatePresence>
          {isAnalyzingFace && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex justify-start"
            >
              <div className="bg-sheriff-bg-elevated border border-sheriff-border px-4 py-3 rounded-[18px_18px_18px_4px] flex items-center gap-2 shadow-xl">
                <span className="text-xs text-sheriff-text-secondary">👤 Анализирую форму лица</span>
                <div className="flex gap-1">
                  <motion.span
                    animate={{ scale: [1, 1.3, 1] }}
                    transition={{ duration: 0.6, repeat: Infinity, delay: 0 }}
                    className="w-1.5 h-1.5 bg-sheriff-accent rounded-full"
                  />
                  <motion.span
                    animate={{ scale: [1, 1.3, 1] }}
                    transition={{ duration: 0.6, repeat: Infinity, delay: 0.15 }}
                    className="w-1.5 h-1.5 bg-sheriff-accent rounded-full"
                  />
                  <motion.span
                    animate={{ scale: [1, 1.3, 1] }}
                    transition={{ duration: 0.6, repeat: Infinity, delay: 0.3 }}
                    className="w-1.5 h-1.5 bg-sheriff-accent rounded-full"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Typing Indicator */}
        <AnimatePresence>
          {isLoading && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex justify-start"
            >
              <div className="bg-sheriff-bg-elevated border border-sheriff-border px-4 py-3 rounded-[18px_18px_18px_4px] flex items-center gap-2 shadow-xl">
                <span className="text-xs text-sheriff-text-secondary">💈 Барбер думает</span>
                <div className="flex gap-1">
                  <motion.span
                    animate={{ scale: [1, 1.3, 1] }}
                    transition={{ duration: 0.6, repeat: Infinity, delay: 0 }}
                    className="w-1.5 h-1.5 bg-sheriff-accent rounded-full"
                  />
                  <motion.span
                    animate={{ scale: [1, 1.3, 1] }}
                    transition={{ duration: 0.6, repeat: Infinity, delay: 0.15 }}
                    className="w-1.5 h-1.5 bg-sheriff-accent rounded-full"
                  />
                  <motion.span
                    animate={{ scale: [1, 1.3, 1] }}
                    transition={{ duration: 0.6, repeat: Infinity, delay: 0.3 }}
                    className="w-1.5 h-1.5 bg-sheriff-accent rounded-full"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div ref={messagesEndRef} />
      </div>

      {/* Hidden file input - positioned for Telegram WebView compatibility */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        onChange={handleImageAttach}
        className="sr-only"
        style={{ position: 'absolute', left: '-9999px' }}
      />

      {/* Input Bar - Premium style with image attachment */}
      <div className="pt-2 border-t border-sheriff-border">
        <PremiumChatInput 
          onSend={handleSend} 
          isLoading={isLoading}
          onImageAttach={triggerFileInput}
          attachedImagesCount={attachedImages.length}
          imagePreviewUrls={imagePreviewUrls}
          onRemoveImage={removeImage}
        />
      </div>
      
      {/* Debug panel for ?debug=1 */}
      {isDebug && (
        <div className="fixed bottom-24 right-2 z-[9999] bg-black/80 text-[10px] text-green-400 p-2 rounded font-mono">
          <div>images: {attachedImages.length}</div>
          <div>previews: {imagePreviewUrls.length}</div>
          <div>loading: {String(isLoading)}</div>
        </div>
      )}
    </div>
  );
};

// Premium Chat Input Component with Image Attachment
interface PremiumChatInputProps {
  onSend: (message: string) => void;
  isLoading: boolean;
  onImageAttach?: () => void;
  attachedImagesCount?: number;
  imagePreviewUrls?: string[];
  onRemoveImage?: (index: number) => void;
}

const PremiumChatInput: React.FC<PremiumChatInputProps> = ({ 
  onSend, 
  isLoading,
  onImageAttach,
  attachedImagesCount = 0,
  imagePreviewUrls = [],
  onRemoveImage,
}) => {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if ((value.trim().length > 0 || attachedImagesCount > 0) && !isLoading) {
        onSend(value.trim());
        setValue('');
      }
    }
  };

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [value]);

  return (
    <div className="space-y-2">
      {/* Image Previews */}
      {imagePreviewUrls.length > 0 && (
        <div className="flex gap-2 px-2">
          {imagePreviewUrls.map((url, index) => (
            <div key={index} className="relative w-16 h-16 rounded-lg overflow-hidden border border-sheriff-border">
              <img src={url} alt={`Attached ${index + 1}`} className="w-full h-full object-cover" />
              <button
                onClick={() => onRemoveImage?.(index)}
                className="absolute top-0.5 right-0.5 w-5 h-5 bg-black/70 rounded-full flex items-center justify-center text-white hover:bg-red-500 transition-colors"
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="relative flex items-end gap-2 p-2 rounded-2xl bg-sheriff-bg-elevated border border-sheriff-border backdrop-blur-md shadow-lg transition-all duration-300 focus-within:border-sheriff-accent/50 focus-within:shadow-sheriff-accent/10">
        {/* Image Attach Button */}
        {onImageAttach && attachedImagesCount < 3 && (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onImageAttach}
            disabled={isLoading}
            className="flex-shrink-0 h-11 w-11 rounded-full flex items-center justify-center bg-white/5 text-sheriff-muted hover:text-sheriff-accent hover:bg-white/10 transition-all"
            title="Прикрепить фото"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
            </svg>
          </motion.button>
        )}

        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={attachedImagesCount > 0 ? "Добавьте вопрос к фото..." : "Ваш вопрос..."}
          disabled={isLoading}
          rows={1}
          className="flex-1 bg-transparent text-white placeholder:text-sheriff-muted text-base px-4 py-3 focus:outline-none resize-none overflow-y-auto max-h-[120px] scrollbar-hide"
          style={{ minHeight: '48px' }}
        />

        <motion.button
          whileHover={!isLoading ? { scale: 1.05 } : {}}
          whileTap={!isLoading ? { scale: 0.95 } : {}}
          onClick={() => {
            if ((value.trim().length > 0 || attachedImagesCount > 0) && !isLoading) {
              onSend(value.trim());
              setValue('');
            }
          }}
          disabled={isLoading || (value.trim().length === 0 && attachedImagesCount === 0)}
          className={`flex-shrink-0 h-11 w-11 rounded-full flex items-center justify-center transition-all duration-300 ${
            (value.trim().length > 0 || attachedImagesCount > 0) && !isLoading
              ? 'bg-sheriff-accent text-black shadow-lg shadow-sheriff-accent/30'
              : 'bg-white/10 text-sheriff-muted cursor-not-allowed'
          }`}
        >
          {isLoading ? (
            <div className="h-5 w-5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
          ) : (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="w-5 h-5 ml-0.5"
            >
              <path d="M3.478 2.405a.75.75 0 00-.926.94l2.432 7.905H13.5a.75.75 0 010 1.5H4.984l-2.432 7.905a.75.75 0 00.926.94 60.519 60.519 0 0018.445-8.986.75.75 0 000-1.218A60.517 60.517 0 003.478 2.405z" />
            </svg>
          )}
        </motion.button>
      </div>
    </div>
  );
};

