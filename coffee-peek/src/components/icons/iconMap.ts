import type { IconProps } from '@phosphor-icons/react';
import {
  ArrowRight,
  Avocado,
  Bread,
  Cake,
  Camera,
  CaretLeft,
  CaretRight,
  Check,
  Coffee,
  CoffeeBean,
  Copy,
  Egg,
  Envelope,
  Eye,
  EyeSlash,
  Factory,
  Footprints,
  Globe,
  GrainsSlash,
  Heart,
  InstagramLogo,
  Laptop,
  Leaf,
  ListStar,
  MapPin,
  Moon,
  PawPrint,
  PencilSimple,
  Phone,
  SealCheck,
  ShoppingBag,
  Storefront,
  Sun,
} from '@phosphor-icons/react';

export type PhosphorIconComponent = React.ComponentType<IconProps>;

export const MATERIAL_ICON_MAP: Record<string, PhosphorIconComponent> = {
  arrow_forward: ArrowRight,
  call: Phone,
  check: Check,
  chevron_left: CaretLeft,
  chevron_right: CaretRight,
  coffee: Coffee,
  content_copy: Copy,
  dark_mode: Moon,
  edit: PencilSimple,
  factory: Factory,
  heart: Heart,
  'instagram-logo': InstagramLogo,
  language: Globe,
  light_mode: Sun,
  'list-star': ListStar,
  location_on: MapPin,
  mail: Envelope,
  photo_camera: Camera,
  public: Globe,
  store: Storefront,
  verified: SealCheck,
  visibility: Eye,
  visibility_off: EyeSlash,
};

export const SHOP_TAG_ICONS: Record<string, PhosphorIconComponent> = {
  roastery: Factory, 'beans-for-sale': ShoppingBag, decaf: CoffeeBean, to_go: Footprints,
  'plant-based-milk': Leaf, 'plan-based-milk': Leaf, laptop_friendly: Laptop,
  'outside-seating': Sun, breakfasts: Egg, bakery: Bread, confectionery: Cake,
  pet_friendly: PawPrint, vegan: Avocado, 'gluten-free': GrainsSlash,
};

const BREW_METHOD_IMAGES: Record<string, string> = {
  aeropress: 'aeropress', 'аэропресс': 'aeropress',
  batchbrew: 'batch-brew', 'батчбрю': 'batch-brew',
  cezve: 'cezve', 'cezve(turkishcoffee)': 'cezve', 'джезва': 'cezve', 'турка': 'cezve',
  chemex: 'chemex', 'кемекс': 'chemex',
  coldbrew: 'cold-brew', 'колдбрю': 'cold-brew',
  espresso: 'espresso', 'эспрессо': 'espresso', v60: 'v60', hariov60: 'v60',
};

export function getBrewMethodImage(name: string): string | undefined {
  const key = name.trim().toLowerCase().replace(/[\s_-]+/g, '');
  const file = Object.hasOwn(BREW_METHOD_IMAGES, key) ? BREW_METHOD_IMAGES[key] : undefined;
  return file ? `/icons/brew-methods/${file}.svg` : undefined;
}

export type MaterialIconName = keyof typeof MATERIAL_ICON_MAP;

export function isMaterialIconName(name: string): name is MaterialIconName {
  return Object.hasOwn(MATERIAL_ICON_MAP, name);
}
