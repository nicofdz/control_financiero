import {
  Beer,
  Car,
  Coffee,
  HeartPulse,
  Home,
  ShoppingCart,
  Sparkles,
  Tag,
  Utensils,
} from "lucide-react";

interface CategoryIconProps {
  name: string;
  className?: string;
}

export function CategoryIcon({ name, className = "h-4 w-4" }: CategoryIconProps) {
  switch (name) {
    case "utensils":
      return <Utensils className={className} />;
    case "coffee":
      return <Coffee className={className} />;
    case "shopping-cart":
      return <ShoppingCart className={className} />;
    case "car":
      return <Car className={className} />;
    case "beer":
      return <Beer className={className} />;
    case "heart-pulse":
      return <HeartPulse className={className} />;
    case "home":
      return <Home className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    default:
      return <Tag className={className} />;
  }
}
