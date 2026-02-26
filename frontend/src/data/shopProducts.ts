export type ShopCategory = "styling" | "haircare" | "beard" | "aftershave";

export interface ShopProduct {
  id: string;
  category: ShopCategory;
  name: string;
  brand: string;
  subtitle?: string;
  description: string;
  shortDescription: string;
  variants: Array<{ volume: string | null; price: number }>;
  priceFrom: number;
  tags: string[];
  image: string;
  isNew?: boolean;
  aiContext?: string;
}

export const shopProducts: ShopProduct[] = [
  // Стайлинг
  {
    id: "styling-powder",
    category: "styling",
    name: "Стайлинг пудра для укладки волос",
    brand: "DAILY CARE",
    subtitle: "Моделирующая пудра с матирующим эффектом",
    description: "Стайлинг пудра для укладки волос подходит для всех типов коротких и средней длины волос. Моделирующая пудра для волос уплотняет и уверенно фиксирует, оказывает явный матирующий эффект и одновременно выполняет роль сухого шампуня. Прическу, созданную с применением матовой пудры, можно поправлять в течение всего дня.",
    shortDescription: "Матовая пудра с сильной фиксацией для коротких и средних волос",
    variants: [{ volume: null, price: 1100 }],
    priceFrom: 1100,
    tags: ["Матовый финиш", "Сильная фиксация"],
    image: "/products/white/powder-styling.webp",
    isNew: false,
    aiContext: "crop, undercut, fade, текстурные укладки, матовый эффект",
  },
  {
    id: "matte-paste",
    category: "styling",
    name: "Паста для укладки волос Матовый финиш",
    brand: "DAILY CARE",
    subtitle: "Матовый финиш и средняя фиксация",
    description: "Паста для укладки волос с матовым финишем. Идеальна для создания структурированных укладок с естественным видом без блеска. Подходит для всех типов волос.",
    shortDescription: "Матовая паста со средней фиксацией для естественных укладок",
    variants: [
      { volume: "50 гр.", price: 900 },
      { volume: "100 гр.", price: 1100 },
    ],
    priceFrom: 900,
    tags: ["Матовый финиш", "Средняя фиксация"],
    image: "/products/white/paste-100.png",
    isNew: false,
    aiContext: "повседневная укладка, естественный вид, средняя длина",
  },
  {
    id: "water-pomade",
    category: "styling",
    name: "Помада для укладки волос на водной основе",
    brand: "DAILY CARE",
    subtitle: "Естественный вид волос",
    description: "Помада для укладки волос на водной основе обеспечивает естественный вид волос. Классическая формула для аккуратных укладок с гибкой фиксацией. Легко смывается водой.",
    shortDescription: "Помада на водной основе с гибкой фиксацией",
    variants: [
      { volume: "50 гр.", price: 900 },
      { volume: "100 гр.", price: 1100 },
    ],
    priceFrom: 900,
    tags: ["Естественный вид", "Гибкая фиксация"],
    image: "/products/white/pomade-100.png",
    isNew: false,
    aiContext: "классические укладки, зачёсанные назад, помпадур, легко смывается",
  },
  {
    id: "styling-spray",
    category: "styling",
    name: "Спрей для укладки волос",
    brand: "DAILY CARE",
    subtitle: "Естественный вид волос",
    description: "Спрей для укладки волос обеспечивает естественный вид волос. Легкая фиксация без утяжеления, подходит для повседневных укладок.",
    shortDescription: "Лёгкий спрей для естественных укладок без утяжеления",
    variants: [{ volume: "100 мл.", price: 950 }],
    priceFrom: 950,
    tags: ["Естественный вид", "Легкая фиксация"],
    image: "/products/white/volume-spray.jpg",
    isNew: false,
    aiContext: "тонкие волосы, объём, лёгкая укладка, быстрая укладка",
  },
  {
    id: "liquid-powder",
    category: "styling",
    name: "Жидкая пудра для волос",
    brand: "DAILY CARE",
    subtitle: "Инновационная текстура",
    description: "Жидкая пудра для волос сочетает преимущества пудры и удобство жидкого средства. Уникальная формула для естественных укладок с матовым финишем.",
    shortDescription: "Жидкая пудра с матовым эффектом и удобным нанесением",
    variants: [{ volume: null, price: 1100 }],
    priceFrom: 1100,
    tags: ["Инновация", "Матовый финиш"],
    image: "/products/white/liquid-powder.png",
    isNew: false,
    aiContext: "удобное нанесение, матовый финиш, текстура",
  },
  
  // Уход за волосами
  {
    id: "daily-care-shampoo",
    category: "haircare",
    name: "Шампунь для волос DAILY CARE",
    brand: "DAILY CARE",
    subtitle: "Ежедневный уход и очищение",
    description: "Шампунь для волос DAILY CARE предназначен для ежедневного использования. Мягкая формула очищает волосы и кожу головы без пересушивания, сохраняя естественный баланс.",
    shortDescription: "Мягкий шампунь для ежедневного использования",
    variants: [
      { volume: "100 мл.", price: 700 },
      { volume: "250 мл.", price: 900 },
    ],
    priceFrom: 700,
    tags: ["Ежедневный шампунь", "Мягкий"],
    image: "/products/white/shampoo-250.png",
    isNew: false,
    aiContext: "уход за волосами, ежедневное мытьё, все типы волос",
  },
  
  // Борода
  {
    id: "beard-oil",
    category: "beard",
    name: "Масло для бороды",
    brand: "DAILY CARE",
    subtitle: "Уход и активация роста",
    description: "Масло для бороды обеспечивает комплексный уход и активацию роста. Смягчает волосы бороды, питает кожу под ней и придает здоровый блеск.",
    shortDescription: "Масло для смягчения и питания бороды",
    variants: [{ volume: "30 мл.", price: 950 }],
    priceFrom: 950,
    tags: ["Уход", "Активация роста"],
    image: "/products/white/beard-oil.jpg",
    isNew: false,
    aiContext: "борода, уход за бородой, смягчение, рост бороды",
  },
  {
    id: "beard-balm",
    category: "beard",
    name: "Крем-бальзам для бороды",
    brand: "DAILY CARE",
    subtitle: "Обычный и с эффектом стайлинга",
    description: "Крем-бальзам для бороды доступен в двух вариантах: обычный для ухода и с эффектом стайлинга для фиксации формы. Многофункциональное средство для комплексного ухода за бородой.",
    shortDescription: "Бальзам для ухода и укладки бороды",
    variants: [{ volume: null, price: 1100 }],
    priceFrom: 1100,
    tags: ["Уход", "Стайлинг"],
    image: "/products/white/beard-balm.jpg",
    isNew: false,
    aiContext: "борода, укладка бороды, фиксация формы",
  },
  
  // После бритья
  {
    id: "aftershave-lotion",
    category: "aftershave",
    name: "Лосьон после бритья",
    brand: "DAILY CARE",
    subtitle: "Успокаивает и освежает",
    description: "Лосьон после бритья успокаивает раздраженную кожу и обеспечивает комфорт после процедуры. Охлаждающий эффект и увлажнение для здоровой кожи.",
    shortDescription: "Успокаивающий лосьон после бритья",
    variants: [{ volume: "100 мл", price: 950 }],
    priceFrom: 950,
    tags: ["Успокаивает", "Охлаждение"],
    image: "/products/white/aftershave-lotion.jpg",
    isNew: false,
    aiContext: "после бритья, раздражение кожи, успокоение",
  },
];


