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
    container: "w-8 h-8 rounded-lg",
    icon: 16,
  },
  md: {
    container: "w-10 h-10 rounded-xl",
    icon: 20,
  },
  lg: {
    container: "w-16 h-16 rounded-2xl",
    icon: 32,
  },
  xl: {
    container: "w-24 h-24 rounded-2xl",
    icon: 48,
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
      className={`inline-flex items-center justify-center bg-zinc-100 text-zinc-700 transition-colors flex-shrink-0 ${config.container} ${containerClassName}`}
      aria-label={`${category} category icon`}
    >
      <IconComponent
        size={config.icon}
        strokeWidth={1.7}
        className={`text-zinc-700 ${className}`}
      />
    </div>
  );
};
