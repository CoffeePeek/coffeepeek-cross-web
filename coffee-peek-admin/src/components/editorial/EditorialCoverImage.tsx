import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ImageOff } from "../../sf/icons";
import { httpClient } from '../../api/core/httpClient';

export function EditorialCoverImage({
  url,
  localUrl,
  className = '',
}: {
  url?: string | null;
  localUrl?: string;
  className?: string;
}) {
  const [objectUrl, setObjectUrl] = useState<string>();
  const image = useQuery({
    queryKey: ['editorial-cover', url],
    queryFn: ({ signal }) => httpClient.getBlob(url!, signal),
    enabled: !!url && !localUrl,
    staleTime: 60_000,
    gcTime: 60_000,
    retry: 1,
  });
  useEffect(() => {
    if (!image.data) {
      setObjectUrl(undefined);
      return;
    }
    const value = URL.createObjectURL(image.data);
    setObjectUrl(value);
    return () => URL.revokeObjectURL(value);
  }, [image.data]);
  const src = localUrl || objectUrl;
  return src ? (
    <img src={src} alt="" className={`aspect-[3/2] w-full object-cover ${className}`} />
  ) : (
    <div
      className={`flex aspect-[3/2] w-full items-center justify-center bg-stone-100 text-text-muted dark:text-stone-400 dark:bg-white/5 ${className}`}
    >
      {image.isFetching ? (
        <span role="status" className="text-xs">
          Загрузка обложки…
        </span>
      ) : (
        <span className="flex items-center gap-2 text-xs">
          <ImageOff className="h-5 w-5" />
          {image.isError ? 'Обложка недоступна' : 'Нет обложки'}
        </span>
      )}
    </div>
  );
}
