// SVG paths ported from the shared Android/iOS CoffeePeek design system:
// core/design-system/src/commonMain/composeResources/drawable/brew_*.xml.
const brewIcons = new Map([
  ['espresso', 'M3 4.5a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1v3H3z M16.5 7.5v13 M3 20.5h17 M6 7.5v2.05a1 1 0 0 0 1 1h3.5a1 1 0 0 0 1-1V7.5 M6 9.5H3 M6 14h5.65v1.25a2.83 2.83 0 0 1-5.65 0z M11.65 14.15H13a1.05 1.05 0 0 1 0 2.1h-1.6'],
  ['batch-brew', 'M3.2 20.25h17.6 M19.7 20.25V4.6a.9.9 0 0 0-.9-.9H5.4a.9.9 0 0 0-.9.9v2.65h15.2 M6.1 11.15h7.45v1.25a4.2 4.2 0 0 1 1.55 3.8 2.15 2.15 0 0 1-2.15 1.9H6.65a2.15 2.15 0 0 1-2.15-1.9 4.3 4.3 0 0 1 1.6-3.8z M13.9 12.35h1.05a1.85 1.85 0 0 1 0 3.7 M9.6 13.65Q7.9 13.7 7.3 15.35'],
  ['v60', 'M3.5 5.8h13.9l-4.95 9.15H8.55z M16.65 7.2h1.55a2.1 2.1 0 0 1 0 4.2h-3.8 M5.2 15h10.7 M8.25 8.9l1.35 2.5'],
  ['chemex', 'M5.6 3.6h10.75a.95.95 0 0 1 .8 1.46l-3.1 4.74v2.15c0 1.17.7 1.95 1.45 2.72l1.85 1.9a2.4 2.4 0 0 1-1.72 4.08H7.35a2.4 2.4 0 0 1-1.72-4.08l1.85-1.9c.89-.92 1.57-1.7 1.57-2.72V9.8L6.65 5.45 4.3 4.85z M9.05 9.8h5 M9.05 12.05h5 M7.9 16.85h7.25'],
  ['aeropress', 'M7.55 3.6h8.9 M10.1 3.6v4.75m3.8-4.75v4.75 M8.25 8.35h7.5v8.45h-7.5z M6.25 16.8h11.5 M7.45 16.8v2.5a.8.8 0 0 0 .8.8h7.5a.8.8 0 0 0 .8-.8v-2.5 M8.3 12.6H11'],
]);

export function OwnerDrinkIcon({ slug }: { slug: string }) {
  const key = slug.toLowerCase().replace(/_/g, '-');
  const path = brewIcons.get(key === 'doppio' ? 'espresso' : key === 'batch' ? 'batch-brew' : key === 'kalita' ? 'v60' : key);
  // Mobile's CoffeePeekDrinkLabel uses this same cup for drinks without a dedicated asset.
  return <span aria-hidden className="grid size-6 shrink-0 sm:size-7 place-items-center rounded-md bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200">
    {path
      ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="size-[1.125rem]"><path d={path} /></svg>
      : <span className="size-4 bg-current [mask:url(/icons/drinks/cup.png)_center/contain_no-repeat]" />}
  </span>;
}
