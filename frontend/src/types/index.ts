/**
 * TypeScript типы для BarberAI Mini App
 */

export interface Style {
  id: string;
  title: string;
  prompt_hint: string;
  variants?: string[];
}

export interface StylesResponse {
  styles: Style[];
}

export interface TryHairstyleRequest {
  photo: File;
  style_id?: string;
  custom_description?: string;
  reference_photo?: File;
  mode?: 'preset' | 'custom' | 'reference';
  variant?: string;
  wish?: string;
  user_id?: string;
}

export interface TryHairstyleResponse {
  success: boolean;
  image_base64?: string;
  error?: string;
}

export interface TryHairstyleDualRequest {
  front_photo: File;
  profile_photo: File;
  style_id?: string;
  custom_description?: string;
  reference_photo?: File;
  mode?: 'preset' | 'custom' | 'reference';
  variant?: string;
  wish?: string;
  user_id?: string;
}

export interface TryHairstyleDualResponse {
  front_image_url: string;
  profile_image_url: string;
  mode: string;
  style_title?: string;
  generated_image_id?: string;  // Для отправки в Telegram
}

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

export interface TelegramWebAppData {
  user?: TelegramUser;
  auth_date?: number;
  hash?: string;
}

// ============== НОВЫЕ ТИПЫ ДЛЯ ЗАПИСИ И ПРЕВЬЮ ==============

export interface Master {
  id: string;
  name: string;
  experience: string; // например "Стаж 5 лет"
  description: string; // специализация
  price_from: number; // минимальная цена услуги
  photo?: string; // URL фото мастера (опционально)
}

export interface Service {
  id: string;
  name: string;
  price: number;
  duration?: number; // продолжительность в минутах (опционально)
  description?: string;
}

export interface BookingPreviewRequest {
  selfie: File; // фото клиента (обязательно)
  reference?: File; // референс-фото (опционально)
  custom_description?: string; // текстовое описание (опционально)
  master_id?: string;
  user_id?: string;
}

export interface BookingRequest {
  master_id: string;
  service_id: string;
  date: string;
  time: string;
  name: string;
  phone: string;
  comment?: string;
  user_id?: string;
  // Опциональные фото для AI-превью
  selfie_url?: string;
  reference_url?: string;
}

export interface BookingResponse {
  success: boolean;
  booking_id?: string;
  message?: string;
  error?: string;
}

// ============== ТИПЫ ДЛЯ AI-ОПРОСА (HAIR QUIZ) ==============

// Канонические типы для справочников
export type FaceShape =
  | "oval"
  | "round"
  | "square"
  | "rectangular"
  | "triangle"
  | "heart"
  | "diamond"
  | "pear";

export type HairType =
  | "straight"
  | "wavy"
  | "curly"
  | "coily"
  | "afro";

export interface HairQuizAnswers {
  // Новые вопросы (v2)
  styling_direction?: string;  // back, forward, side, none
  fringe_preference?: string;  // yes, no, unsure
  top_length?: string;         // short, medium, long
  sides_style?: string;        // skin, short_fade, taper
  styling_time?: string;       // minimal, moderate, extended
  hair_type?: HairType | string;
  face_shape?: FaceShape | string;
  beard?: string;              // none, stubble, full
  // Legacy fields (для обратной совместимости)
  density?: string;
  lifestyle?: string;
  boldness_level?: string;
}

export interface HairQuizVariant {
  id: string;
  style_id?: string; // ID стиля из каталога (для привязки к существующим стилям)
  title: string;
  description: string;
  reason?: string; // Обоснование от AI, почему этот стиль подходит
  image_prompt_en?: string;
  tags?: string[];
  reference_image_url?: string | null;
}

export interface HairQuizResponse {
  variants: HairQuizVariant[];
}

// ============== ТИПЫ ДЛЯ AI-FAQ ==============

export interface HairFaqRequest {
  question: string;
  face_shape?: FaceShape;
  hair_type?: HairType;
  user_id?: string;
  session_id?: string;
}

export interface HairFaqResponse {
  answer: string;
}

// ============== ТИПЫ ДЛЯ FAQ-ЧАТА ==============

export type ChatMessageRole = 'user' | 'assistant' | 'assistant-thinking';

export interface ChatMessage {
  id: string;
  role: ChatMessageRole;
  text: string;
  images?: string[];  // URLs изображений для vision
  createdAt: number;
}

// ============== ТИПЫ ДЛЯ СГЕНЕРИРОВАННЫХ ИЗОБРАЖЕНИЙ ==============

export interface GeneratedImage {
  id: string;
  user_id: string;
  style_id?: string;
  style_title?: string;
  mode?: string;
  image_url: string;
  created_at: string;
  sent_to_telegram?: boolean;
}

// ============== ТИПЫ ДЛЯ AI-ПРЕСЕТОВ ==============

export interface AiPreset {
  id: string;
  title: string;
  systemPrompt: string;
  requiresPhoto?: boolean;
  initialMessage?: string;
}


