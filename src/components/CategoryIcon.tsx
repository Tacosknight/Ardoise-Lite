import {
  Bed,
  Car,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Ticket,
  Utensils,
} from 'lucide-react-native';
import React from 'react';
import { ExpenseCategory } from '../domain/categories';
import { COLORS, ICON_STROKE_WIDTH } from '../theme/tokens';

interface CategoryIconProps {
  category: ExpenseCategory;
  size?: number;
  color?: string;
}

export function CategoryIcon({
  category,
  size = 16,
  color = COLORS.onSurface,
}: CategoryIconProps) {
  switch (category) {
    case 'food':
      return <Utensils size={size} color={color} strokeWidth={ICON_STROKE_WIDTH} />;
    case 'groceries':
      return <ShoppingCart size={size} color={color} strokeWidth={ICON_STROKE_WIDTH} />;
    case 'transport':
      return <Car size={size} color={color} strokeWidth={ICON_STROKE_WIDTH} />;
    case 'lodging':
      return <Bed size={size} color={color} strokeWidth={ICON_STROKE_WIDTH} />;
    case 'activities':
      return <Ticket size={size} color={color} strokeWidth={ICON_STROKE_WIDTH} />;
    case 'shopping':
      return <ShoppingBag size={size} color={color} strokeWidth={ICON_STROKE_WIDTH} />;
    case 'bills':
      return <Receipt size={size} color={color} strokeWidth={ICON_STROKE_WIDTH} />;
    case 'other':
    default:
      return <Tag size={size} color={color} strokeWidth={ICON_STROKE_WIDTH} />;
  }
}
