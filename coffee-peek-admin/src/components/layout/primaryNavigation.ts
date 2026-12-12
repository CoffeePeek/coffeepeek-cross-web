import { CircleGauge, Coffee, MessageSquareText, Users } from "../../sf/icons";

const primaryNavigation = [
  { path: '/dashboard', label: 'Обзор', icon: CircleGauge },
  { path: '/shops', label: 'Заявки кофеен', icon: Coffee, moderatorOnly: true },
  { path: '/check-ins', label: 'Чекины', icon: MessageSquareText, moderatorOnly: true },
  { path: '/published-shops', label: 'Кофейни', icon: Coffee, adminOnly: true },
  { path: '/users', label: 'Пользователи', icon: Users, moderatorOnly: true },
];

export function getPrimaryNavigation({ isAdmin, isModerator }: { isAdmin: boolean; isModerator: boolean }) {
  return primaryNavigation.filter(item => item.adminOnly ? isAdmin : item.moderatorOnly ? isModerator : true);
}
