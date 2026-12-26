import { useTheme } from '../../contexts/ThemeContext';
import { getThemeColors } from '../../design-system';
import { useMobileAppDownloads } from '../../hooks/queries/useMobileAppDownloads';
import Button from '../Button';
import DownloadButton from './DownloadButton';

interface AppDownloadOptionsProps {
  layout?: 'inline' | 'dialog';
  className?: string;
  /** Status text colour when the options sit on a non-theme background. */
  mutedColor?: string;
  placement?: string;
}

/** All installation channels stay visible; availability comes from the current release config. */
export default function AppDownloadOptions({ layout = 'inline', className = '', mutedColor, placement }: AppDownloadOptionsProps) {
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const statusColor = mutedColor ?? c.textSecondary;
  const { data, isLoading, isError, refetch } = useMobileAppDownloads();
  const channels = [
    { key: 'google-play', name: 'Google Play', label: 'Скачать в Google Play', href: '/download/android',
      available: !!(data?.android.googlePlay.available && data.android.googlePlay.url) },
    { key: 'app-store', name: 'App Store', label: 'Скачать в App Store', href: '/download/ios',
      available: !!(data?.ios.appStore.available && data.ios.appStore.url) },
    { key: 'apk', name: 'APK', label: 'Скачать APK', href: '/download/apk',
      available: !!(data?.android.apk.available && data.android.apk.url) },
  ];
  const option = (channel: typeof channels[number]) => <div key={channel.key} className="flex min-w-0 flex-col items-center gap-2">
    <DownloadButton channel={channel.key} href={channel.href}
      label={channel.available ? channel.label : `${channel.name} — пока недоступно`}
      placement={placement}
      disabled={!channel.available || isLoading || isError}
      className={layout === 'dialog' ? `!w-full !rounded-xl ${channel.key === 'apk' ? '!border-stone-500/50' : channel.key === 'google-play' ? 'max-w-[162px]' : 'max-w-[144px]'}` : ''} />
    {!channel.available && !isLoading && !isError && <span className="text-center text-xs" style={{ color: statusColor }}>Пока недоступно</span>}
  </div>;

  return <div className={className} aria-busy={isLoading}>
    {isLoading && <p role="status" className="mb-3 text-sm" style={{ color: statusColor }}>Загружаем способы установки…</p>}
    {(isError || (!isLoading && !data)) && <div role="alert" className="mb-4 space-y-3 text-sm" style={{ color: statusColor }}>
      <p>Не удалось загрузить способы установки.</p>
      <Button variant="secondary" className={layout === 'dialog' ? 'mx-auto' : ''} onClick={() => void refetch()}>Попробовать ещё раз</Button>
    </div>}
    {layout === 'dialog' ? <>
      <div className="grid grid-cols-2 gap-3">{channels.slice(0, 2).map(option)}</div>
      <div className="mt-5 border-t pt-5" style={{ borderColor: c.border }}>{option(channels[2])}</div>
    </> : <div className="flex flex-wrap items-start gap-3">{channels.map(option)}</div>}
  </div>;
}
