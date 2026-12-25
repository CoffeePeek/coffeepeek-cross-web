import minsk from '../constants/minskCatalog.json';
import extra from './cityTopics.json';

export interface CityTopic {
  path: string; label?: string; heading: string; title: string; description: string; guide: string;
  filters: { type?: string; tags?: string[]; origin?: { latitude: number; longitude: number }; radiusKm?: number };
}

export const cityTopics: CityTopic[] = [...Object.values(minsk.collections), ...extra.topics];
export const isMetroTopic = (topic: CityTopic) => topic.path.includes('/metro/');
export const topicsOfCity = (slug: string) => cityTopics.filter(topic => topic.path.startsWith(`/cities/${slug}/`));
