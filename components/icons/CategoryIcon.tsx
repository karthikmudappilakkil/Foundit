import React from "react";
import {
  Laptop,
  Smartphone,
  Key,
  Headphones,
  Wallet,
  CreditCard,
  Droplet,
  BookOpen,
  Package,
  LucideIcon,
} from "lucide-react";
import { ItemCategory } from "@/models/Item";

interface CategoryIconProps {
  category: ItemCategory | string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  containerClassName?: string;
}

const iconMap: Record<string, LucideIcon> = {
  electronics: Laptop,
  laptop: Laptop,
  smartphone: Smartphone,
  phone: Smartphone,
  keys: Key,
  earbuds: Headphones,
  headphones: Headphones,
  wallets: Wallet,
  wallet: Wallet,
  id_cards: CreditCard,
  id_card: CreditCard,
  water_bottles: Droplet,
  water_bottle: Droplet,
  books: BookOpen,
  book: BookOpen,
  notebook: BookOpen,
  accessories: Package,
  other: Package,
};

const sizeStyles = {
  sm: {
    container: "w-9 h-9 rounded-lg",
    icon: 18,
  },
  md: {
    container: "w-12 h-12 rounded-xl",
    icon: 24,
  },
  lg: {
    container: "w-20 h-20 rounded-2xl",
    icon: 40,
  },
  xl: {
    container: "w-36 h-36 rounded-3xl",
    icon: 64,
  },
};

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  category,
  size = "md",
  className = "",
  containerClassName = "",
}) => {
  const normalized = category.toLowerCase().replace(/[\s-]/g, "_");
  const IconComponent = iconMap[normalized] || Package;
  const config = sizeStyles[size] || sizeStyles.md;

  return (
    <div
      className={`inline-flex items-center justify-center bg-slate-100 text-slate-800 transition-colors flex-shrink-0 ${config.container} ${containerClassName}`}
      aria-label={`${category} category icon`}
    >
      <IconComponent
        size={config.icon}
        strokeWidth={1.8}
        className={`text-slate-700 ${className}`}
      />
    </div>
  );
};
