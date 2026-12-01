export function buildCoffeeMetadata(coffee) {
  const name = coffee.name || 'Кофе';
  const roaster = coffee.roaster?.name;
  const countries = coffee.countries?.map(country => country.nameRu || country.nameEn).filter(Boolean) || [];
  const details = [
    `Кофе «${name}»${roaster ? ` от ${roaster}` : ''}.`,
    countries.length ? `Происхождение: ${countries.join(', ')}.` : '',
    coffee.tasteDescriptors?.length ? `Во вкусе: ${coffee.tasteDescriptors.join(', ')}.` : '',
    'Характеристики и предложения продавцов на CoffeePeek.',
  ];
  return { title: roaster ? `${name} — ${roaster}` : name, description: details.filter(Boolean).join(' ') };
}
