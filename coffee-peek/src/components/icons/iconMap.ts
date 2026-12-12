import type { IconProps } from '@phosphor-icons/react';
import { InstagramLogo } from "@phosphor-icons/react";
import { Avocado, Bread, CoffeeBean, Egg, Factory, GrainsSlash } from "../../sf/custom";
import { ListStar } from "../../sf/icons";
import { Copy } from "../../sf/icons";
import { ArrowRight, Cake, Camera, CaretLeft, CaretRight, Check, Coffee, Envelope, Eye, EyeSlash, Footprints, Globe, Heart, Laptop, Leaf, MapPin, Moon, PawPrint, PencilSimple, Phone, SealCheck, ShoppingBag, Storefront, Sun } from "../../sf/icons";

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
  cezve: 'cezve', cezveturkishcoffee: 'cezve', 'cezve(turkishcoffee)': 'cezve', 'джезва': 'cezve', 'турка': 'cezve',
  chemex: 'chemex', 'кемекс': 'chemex',
  coldbrew: 'cold-brew', 'колдбрю': 'cold-brew',
  mokapot: 'moka-pot', 'мока': 'moka-pot', 'гейзернаякофеварка': 'moka-pot',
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
