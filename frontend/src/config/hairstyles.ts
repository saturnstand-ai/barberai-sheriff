// Конфигурация стилей с превью-изображениями
// Sheriff Barbershop - расширенный каталог стрижек

export type HairLength = "short" | "medium" | "long";
export type HairVibe = "classic" | "modern" | "messy" | "disconnected";

export interface HairstyleConfig {
    id: string;
    title: string; // Название на русском
    label: string; // Для обратной совместимости
    description: string; // Prompt для AI
    previewImage?: string; // Путь к превью-изображению
    tags?: string[]; // Теги на русском
    shortDescription?: string; // Краткое описание на русском
    variations?: string; // Вариации на русском
    length?: HairLength; // Длина волос
    vibe?: HairVibe; // Стиль/настроение
    hiddenInCatalog?: boolean; // Скрыть из каталога
}

export const HAIRSTYLE_CONFIGS: HairstyleConfig[] = [
    // === КЛЮЧЕВЫЕ СТИЛИ (для быстрых пресетов) ===
    {
        id: "fade",
        title: "Фейд",
        label: "Fade",
        description: "Short fade haircut, clean fade transition, short on top, professional barbershop finish",
        previewImage: "/styles/catalog/1-fade.jpg",
        tags: ["Классика", "Универсальная"],
        shortDescription: "Плавный переход от коротких висков к более длинному верху. Универсальная стрижка, подходящая для любой формы лица.",
        variations: "Низкий фейд / Средний / Высокий",
        length: "short",
        vibe: "classic"
    },
    {
        id: "textured_crop",
        title: "Текстурный кропп",
        label: "Textured Crop",
        description: "Textured crop haircut with choppy fringe, modern French crop, textured messy top with clean faded sides",
        previewImage: "/styles/catalog/3-textured-crop.jpg",
        tags: ["Текстурная", "Трендовая"],
        shortDescription: "Текстурный верх с рваной чёлкой и чистыми боками. Одна из самых популярных современных мужских стрижек.",
        variations: "С чёлкой / Без чёлки / Рваный",
        length: "short",
        vibe: "modern"
    },
    {
        id: "side_part",
        title: "Сайд парт",
        label: "Side Part",
        description: "Classic side part haircut, clean side parting, gentleman's cut, polished professional look",
        previewImage: "/styles/catalog/4-side-part.jpg",
        tags: ["Деловая", "Элегантная"],
        shortDescription: "Классическая стрижка с боковым пробором. Идеально для делового стиля и официальных мероприятий.",
        variations: "Низкий пробор / Высокий / С фейдом",
        length: "medium",
        vibe: "classic"
    },
    {
        id: "slick_back",
        title: "Сликбэк",
        label: "Slick Back",
        description: "Classic slicked back hair, glossy finish, professional look, pomade styling",
        previewImage: "/styles/catalog/5-slick-back.jpg",
        tags: ["Деловая", "Элегантная"],
        shortDescription: "Гладко зачёсанные назад волосы с глянцевым финишем. Идеально для делового стиля и важных встреч.",
        variations: "Классический / Современный / Мокрый эффект",
        length: "medium",
        vibe: "classic"
    },
    {
        id: "wolf_cut",
        title: "Wolf cut",
        label: "Wolf Cut",
        description: "Wolf cut hairstyle, shaggy layered mullet hybrid, textured layers, volume on crown, messy rock style",
        previewImage: "/styles/catalog/10-wolf-cut.jpg",
        tags: ["Трендовая", "Дерзкая", "Многослойная"],
        shortDescription: "Многослойная стрижка с объёмом на макушке и удлинением к затылку. Микс маллета и шэг — тренд последних лет.",
        variations: "Короткий / Средний / Удлинённый",
        length: "medium",
        vibe: "modern"
    },
    
    // === ДОПОЛНИТЕЛЬНЫЕ СТИЛИ ===
    {
        id: "taper_fade",
        title: "Тейпер фейд",
        label: "Taper Fade",
        description: "Taper fade haircut, gradual blend on sides and back, clean professional finish",
        previewImage: "/styles/catalog/2-taper-fade.jpg",
        tags: ["Чистая", "Универсальная"],
        shortDescription: "Плавный переход на висках и затылке. Более мягкий вариант фейда, подходит для консервативного стиля.",
        variations: "Низкий / Средний / Высокий",
        length: "short",
        vibe: "classic"
    },
    {
        id: "curtains",
        title: "Шторы",
        label: "Curtains",
        description: "Curtain bangs hairstyle, middle part fringe, 90s inspired, effortless cool look",
        previewImage: "/styles/catalog/6-curtains.jpg",
        tags: ["Молодёжная", "Ретро", "С чёлкой"],
        shortDescription: "Чёлка, разделённая на две стороны по центру. Возвращение стиля 90-х, популярный у молодёжи тренд.",
        variations: "Короткие / Средние / Длинные",
        length: "medium",
        vibe: "modern"
    },
    {
        id: "mullet",
        title: "Маллет",
        label: "Mullet",
        description: "Modern mullet haircut, short on top and sides, longer in back, business in front party in back",
        previewImage: "/styles/catalog/7-mullet.jpg",
        tags: ["Дерзкая", "Ретро", "Трендовая"],
        shortDescription: "Короткий верх и бока с удлинённым затылком. Стрижка для смелых — снова на пике моды.",
        variations: "Классический / Современный / Текстурный",
        length: "long",
        vibe: "modern"
    },
    {
        id: "pompadour",
        title: "Помпадур",
        label: "Pompadour",
        description: "Pompadour hairstyle, volume pushed back, short faded sides, classic barbershop style",
        previewImage: "/styles/catalog/8-pompadour.jpg",
        tags: ["Объёмная", "Элегантная", "Ретро"],
        shortDescription: "Объёмная укладка назад с короткими боками. Элегантный стиль для уверенных в себе мужчин.",
        variations: "Классический / Современный / Дисконнект",
        length: "medium",
        vibe: "classic"
    },
    {
        id: "caesar",
        title: "Цезарь",
        label: "Caesar",
        description: "Caesar cut, short horizontal fringe, uniform length, clean classic look",
        previewImage: "/styles/catalog/caesar.jpg",
        tags: ["Классика", "Практичная"],
        shortDescription: "Короткая стрижка с горизонтальной чёлкой. Минималистичный стиль, не требующий сложной укладки.",
        variations: "Классический / Текстурный / С фейдом",
        length: "short",
        vibe: "classic"
    },
    {
        id: "quiff",
        title: "Квифф",
        label: "Quiff",
        description: "Quiff hairstyle, volume forward and up, short faded sides, modern barbershop cut",
        previewImage: "/styles/catalog/14-undercut.jpg",
        tags: ["Объёмная", "Динамичная"],
        shortDescription: "Объём вверх и вперёд с короткими висками. Динамичная стрижка для активных и стильных.",
        variations: "Небрежный / Текстурный / Аккуратный",
        length: "medium",
        vibe: "modern"
    },
    {
        id: "flow_cut",
        title: "Стрижка flow",
        label: "Flow Cut",
        description: "Flow hairstyle, medium length swept back, hockey hair, natural movement",
        previewImage: "/styles/catalog/9-flow.jpg",
        tags: ["Естественная", "Спортивная"],
        shortDescription: "Волосы средней длины с естественным потоком назад. Популярна среди хоккеистов и спортсменов.",
        variations: "Короткий flow / Средний / Длинный",
        length: "medium",
        vibe: "modern"
    },
    {
        id: "long_crop",
        title: "Удлинённый кропп",
        label: "Long Crop",
        description: "Long crop haircut, extended textured fringe, longer top with faded sides",
        previewImage: "/styles/catalog/11-long-crop.jpg",
        tags: ["Текстурная", "С чёлкой"],
        shortDescription: "Удлинённая версия кроппа с более длинной чёлкой. Больше возможностей для укладки.",
        variations: "Прямая чёлка / Рваная / На бок",
        length: "medium",
        vibe: "modern"
    },
    {
        id: "classic_long",
        title: "Классическая удлинённая",
        label: "Classic Long",
        description: "Classic medium length haircut, timeless gentleman style, versatile styling options",
        previewImage: "/styles/catalog/12-classic-medium.jpg",
        tags: ["Универсальная"],
        shortDescription: "Классическая мужская стрижка средней длины. Вневременной стиль с множеством вариантов укладки.",
        variations: "Назад / На бок / Свободная",
        length: "medium",
        vibe: "classic"
    },
    {
        id: "crop",
        title: "Кропп",
        label: "Crop",
        description: "Short french crop with blunt fringe and faded sides, textured top, contemporary barbershop style",
        previewImage: "/styles/catalog/13-crop.jpg",
        tags: ["Текстурная", "Модная"],
        shortDescription: "Текстурный верх с ровной или рваной чёлкой. Практичная и стильная стрижка для повседневного образа.",
        variations: "Классический / Текстурный / С чёлкой",
        length: "short",
        vibe: "modern"
    },
    {
        id: "undercut",
        title: "Андеркат",
        label: "Undercut",
        description: "Undercut haircut, short sides and back, longer on top, clean disconnect, barbershop style",
        previewImage: "/styles/catalog/14-undercut.jpg",
        tags: ["Контрастная", "Смелая", "Трендовая"],
        shortDescription: "Резкий контраст между короткими боками и длинным верхом. Стильный и дерзкий образ.",
        variations: "Дисконнект / Зачёс назад / С пробором",
        length: "medium",
        vibe: "disconnected"
    },
    {
        id: "curly_volume",
        title: "Кудри",
        label: "Curly volume",
        description: "Medium-length curly hair with natural volume, defined curls (not afro-like), barbershop styling",
        previewImage: "/styles/catalog/15-curly-volume.jpg",
        tags: ["Кудрявая", "Натуральная", "Объёмная"],
        shortDescription: "Объёмная стрижка для натуральных кудрей. Подчёркивает текстуру и естественную красоту волос.",
        variations: "Короткие кудри / Средний объём / Максимальный",
        length: "medium",
        vibe: "modern"
    },
    {
        id: "messy_style",
        title: "Небрежный стиль",
        label: "Messy style",
        description: "Textured messy look, casual and effortless, modern styling",
        previewImage: "/styles/catalog/18-messy-style.jpg",
        tags: ["Текстурная", "Кэжуал"],
        shortDescription: "Намеренно небрежная укладка с текстурой. Расслабленный и естественный образ на каждый день.",
        variations: "Короткий / Средний / Удлинённый",
        length: "medium",
        vibe: "messy"
    },
    {
        id: "buzz_cut",
        title: "Buzz Cut",
        label: "Buzz Cut",
        description: "Buzz cut hairstyle, very short clipper cut, clean and low maintenance, classic barbershop cut",
        previewImage: "/styles/catalog/buzz-cut.jpg",
        tags: ["Универсальная", "Практичная", "Минималистичная"],
        shortDescription: "Короткая стрижка машинкой — универсальный выбор для тех, кто ценит практичность и стиль.",
        variations: "Лысина (под ноль) / Buzz Cut / Отросший Buzz Cut",
        length: "short",
        vibe: "classic"
    },
    {
        id: "buzz",
        title: "Бокс",
        label: "Buzz cut",
        description: "Even short buzz cut all over with clean hairline, uniform length, classic barbershop finish",
        previewImage: "/styles/catalog/16-box-cut.jpg",
        tags: ["Минималистичная", "Практичная", "Спортивная"],
        shortDescription: "Короткая стрижка машинкой по всей голове. Минимум ухода, максимум практичности и стиля.",
        variations: "Одна длина / С переходом на висках",
        length: "short",
        vibe: "classic",
        hiddenInCatalog: true
    },
    {
        id: "fringe",
        title: "С чёлкой",
        label: "Fringe",
        description: "Hair falling over the forehead, textured or straight bangs",
        previewImage: "/styles/catalog/17-fringe.jpg",
        tags: ["Молодёжная", "Трендовая", "С чёлкой"],
        shortDescription: "Стрижка с чёлкой, падающей на лоб. Молодёжный и модный образ для смелых экспериментаторов.",
        variations: "Текстурная / Прямая / Шторки",
        length: "medium",
        vibe: "modern",
        hiddenInCatalog: true
    }
];

// Маппинг ID из API к ID в конфиге (для обратной совместимости)
export const STYLE_ID_MAP: Record<string, string> = {
    "fade_low": "fade",
    "fade_mid": "fade",
    "fade_high": "fade",
    "slickback": "slick_back",
    "slick": "slick_back",
    "messystyle": "messy_style",
    "messy": "messy_style",
    "curlyvolume": "curly_volume",
    "curly-volume": "curly_volume",
    "curly": "curly_volume",
};

// Функция для получения конфига по ID (с учётом маппинга)
export function getHairstyleConfig(id: string): HairstyleConfig | undefined {
    const mappedId = STYLE_ID_MAP[id] || id;
    return HAIRSTYLE_CONFIGS.find(h => h.id === mappedId);
}

// ID стилей для быстрых пресетов (ключевые стили Sheriff)
export const QUICK_STYLE_IDS = [
    'fade',
    'textured_crop', 
    'side_part',
    'slick_back',
    'wolf_cut',
    'pompadour'
];

