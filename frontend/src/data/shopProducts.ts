export type ShopCategory = "styling" | "haircare" | "beard" | "aftershave";

export interface ShopProduct {
  id: string;
  category: ShopCategory;
  name: string;
  subtitle?: string;
  description: string;
  variants: Array<{ volume: string | null; price: number }>;
  priceFrom: number;
  tags: string[];
  image: string;
  isNew?: boolean;
}

export const shopProducts: ShopProduct[] = [
  // Стайлинг
  {
    id: "styling-powder",
    category: "styling",
    name: "Стайлинг пудра для укладки волос",
    subtitle: "Моделирующая пудра с матирующим эффектом",
    description: "Стайлинг пудра для укладки волос подходит для всех типов коротких и средней длины волос. Моделирующая пудра для волос уплотняет и уверенно фиксирует, оказывает явный матирующий эффект и одновременно выполняет роль сухого шампуня. Прическу, созданную с применением матовой пудры, можно поправлять в течение всего дня.",
    variants: [{ volume: null, price: 1100 }],
    priceFrom: 1100,
    tags: ["Матовый финиш", "Сильная фиксация"],
    image: "/products/white/powder-styling.webp",
    isNew: false,
  },
  {
    id: "matte-paste",
    category: "styling",
    name: "Паста для укладки волос Матовый финиш",
    subtitle: "Матовый финиш и средняя фиксация",
    description: "Паста для укладки волос с матовым финишем. Идеальна для создания структурированных укладок с естественным видом без блеска. Подходит для всех типов волос.",
    variants: [
      { volume: "50 гр.", price: 900 },
      { volume: "100 гр.", price: 1100 },
    ],
    priceFrom: 900,
    tags: ["Матовый финиш", "Средняя фиксация"],
    image: "/products/white/paste-100.png",
    isNew: false,
  },
  {
    id: "water-pomade",
    category: "styling",
    name: "Помада для укладки волос на водной основе",
    subtitle: "Естественный вид волос",
    description: "Помада для укладки волос на водной основе обеспечивает естественный вид волос. Классическая формула для аккуратных укладок с гибкой фиксацией. Легко смывается водой.",
    variants: [
      { volume: "50 гр.", price: 900 },
      { volume: "100 гр.", price: 1100 },
    ],
    priceFrom: 900,
    tags: ["Естественный вид", "Гибкая фиксация"],
    image: "/products/white/pomade-100.png",
    isNew: false,
  },
  {
    id: "styling-spray",
    category: "styling",
    name: "Спрей для укладки волос",
    subtitle: "Естественный вид волос",
    description: "Спрей для укладки волос обеспечивает естественный вид волос. Легкая фиксация без утяжеления, подходит для повседневных укладок.",
    variants: [{ volume: "100 мл.", price: 950 }],
    priceFrom: 950,
    tags: ["Естественный вид", "Легкая фиксация"],
    image: "/products/white/volume-spray.jpg",
    isNew: false,
  },
  {
    id: "liquid-powder",
    category: "styling",
    name: "Жидкая пудра для волос",
    subtitle: "Инновационная текстура",
    description: "Жидкая пудра для волос сочетает преимущества пудры и удобство жидкого средства. Уникальная формула для естественных укладок с матовым финишем.",
    variants: [{ volume: null, price: 1100 }],
    priceFrom: 1100,
    tags: ["Инновация", "Матовый финиш"],
    image: "/products/white/liquid-powder.png",
    isNew: false,
  },
  
  // Уход за волосами
  {
    id: "daily-care-shampoo",
    category: "haircare",
    name: "Шампунь для волос DAILY CARE",
    subtitle: "Ежедневный уход и очищение",
    description: "Шампунь для волос DAILY CARE предназначен для ежедневного использования. Мягкая формула очищает волосы и кожу головы без пересушивания, сохраняя естественный баланс.",
    variants: [
      { volume: "100 мл.", price: 700 },
      { volume: "250 мл.", price: 900 },
    ],
    priceFrom: 700,
    tags: ["Ежедневный шампунь", "Мягкий"],
    image: "/products/white/shampoo-250.png",
    isNew: false,
  },
  
  // Борода
  {
    id: "beard-oil",
    category: "beard",
    name: "Масло для бороды",
    subtitle: "Уход и активация роста",
    description: "Масло для бороды обеспечивает комплексный уход и активацию роста. Смягчает волосы бороды, питает кожу под ней и придает здоровый блеск.",
    variants: [{ volume: "30 мл.", price: 950 }],
    priceFrom: 950,
    tags: ["Уход", "Активация роста"],
    image: "/products/white/beard-oil.jpg",
    isNew: false,
  },
  {
    id: "beard-balm",
    category: "beard",
    name: "Крем-бальзам для бороды",
    subtitle: "Обычный и с эффектом стайлинга",
    description: "Крем-бальзам для бороды доступен в двух вариантах: обычный для ухода и с эффектом стайлинга для фиксации формы. Многофункциональное средство для комплексного ухода за бородой.",
    variants: [{ volume: null, price: 1100 }],
    priceFrom: 1100,
    tags: ["Уход", "Стайлинг"],
    image: "/products/white/beard-balm.jpg",
    isNew: false,
  },
  
  // После бритья
  {
    id: "aftershave-lotion",
    category: "aftershave",
    name: "Лосьон после бритья",
    subtitle: "Успокаивает и освежает",
    description: "Лосьон после бритья успокаивает раздраженную кожу и обеспечивает комфорт после процедуры. Охлаждающий эффект и увлажнение для здоровой кожи.",
    variants: [{ volume: "100 мл", price: 950 }],
    priceFrom: 950,
    tags: ["Успокаивает", "Охлаждение"],
    image: "/products/white/aftershave-lotion.jpg",
    isNew: false,
  },
];


