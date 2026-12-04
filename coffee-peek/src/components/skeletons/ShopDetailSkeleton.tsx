import { useTheme } from '../../contexts/ThemeContext';
import { getThemeColors } from '../../design-system';
import Shimmer from './Shimmer';

export default function ShopDetailSkeleton() {
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const panel = { background: c.surface, borderColor: c.border };
  const stats = <div className="grid grid-cols-2 gap-2">{[0, 1].map(key => <div key={key} className="space-y-2 rounded-2xl border p-4" style={panel}><Shimmer width="45%" height={22} /><Shimmer width="70%" height={12} /></div>)}</div>;
  return <div role="status" aria-label="Загрузка кофейни" className="min-h-screen pb-28" style={{ background: c.background }}>
    <div className="mx-auto max-w-[1120px] gap-7 sm:p-6 lg:grid lg:max-w-[1280px] lg:grid-cols-[minmax(0,1fr)_320px] lg:p-8 xl:grid-cols-[minmax(0,1fr)_352px] xl:gap-8">
      <div className="min-w-0">
        <section aria-hidden="true" className="relative h-[340px] overflow-hidden rounded-b-3xl sm:h-[420px] sm:rounded-[28px] lg:h-[380px] xl:h-[420px]">
          <Shimmer height="100%" className="!rounded-none" />
          <div className="absolute inset-x-4 top-4 flex justify-between"><Shimmer width={44} height={44} circle /><Shimmer width={44} height={44} circle /></div>
          <div className="absolute inset-x-5 bottom-5 space-y-3"><Shimmer width="55%" height={32} /><Shimmer width="70%" height={20} /></div>
        </section>
        <div aria-hidden="true" className="mx-auto max-w-[920px] space-y-7 p-4 sm:px-0 sm:pt-6 lg:pt-7">
          <div className="lg:hidden">{stats}</div>
          {[0, 1, 2].map(key => <section key={key} className="space-y-3"><Shimmer width={150} height={26} /><div className="space-y-3 rounded-3xl border p-5" style={panel}><Shimmer height={16} /><Shimmer width="95%" height={16} /><Shimmer width="70%" height={16} /></div></section>)}
        </div>
      </div>
      <div aria-hidden="true" className="hidden space-y-7 lg:block">
        {stats}<Shimmer height={48} circle />
        {[0, 1, 2].map(key => <section key={key} className="space-y-3"><Shimmer width="50%" height={26} /><div className="space-y-5 rounded-3xl border p-5" style={panel}>{Array.from({ length: key + 1 }, (_, row) => <Shimmer key={row} height={20} />)}</div></section>)}
      </div>
    </div>
  </div>;
}
