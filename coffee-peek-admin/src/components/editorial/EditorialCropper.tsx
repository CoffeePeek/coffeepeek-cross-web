import { useLayoutEffect, useRef, useState } from 'react';
import ReactCrop from 'react-image-crop';
import type { EditorialCrop } from '../../api/editorialCollections';
import { fitEditorialSource, type EditorialSource } from '../../utils/editorialCover';

const ariaLabels = {
  cropArea: 'Выбранная область. Перемещайте стрелками на клавиатуре',
  nwDragHandle: 'Изменить размер: верхний левый угол',
  nDragHandle: 'Изменить размер: верхняя сторона',
  neDragHandle: 'Изменить размер: верхний правый угол',
  eDragHandle: 'Изменить размер: правая сторона',
  seDragHandle: 'Изменить размер: нижний правый угол',
  sDragHandle: 'Изменить размер: нижняя сторона',
  swDragHandle: 'Изменить размер: нижний левый угол',
  wDragHandle: 'Изменить размер: левая сторона',
};

export function EditorialCropper({ source, url, crop, disabled, onChange }: {
  source: EditorialSource;
  url: string;
  crop: EditorialCrop;
  disabled: boolean;
  onChange: (crop: EditorialCrop) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () => setSize(fitEditorialSource(source.width, source.height, element.clientWidth, element.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [source.width, source.height]);

  return <div className="flex min-h-0 flex-1 bg-stone-100 p-4 dark:bg-stone-950/40 sm:p-6">
    <div ref={stage} className="flex min-h-0 min-w-0 flex-1 items-center justify-center">
      {size.width > 0 && size.height > 0 && <ReactCrop
        className="editorial-cropper"
        style={{ width: size.width, height: size.height }}
        crop={{ unit: '%', x: crop.x * 100, y: crop.y * 100, width: crop.width * 100, height: crop.height * 100 }}
        aspect={3 / 2}
        minWidth={Math.min(64, size.width)}
        disabled={disabled}
        keepSelection
        ruleOfThirds
        ariaLabels={ariaLabels}
        onChange={(_, percent) => onChange({ x: percent.x / 100, y: percent.y / 100, width: percent.width / 100, height: percent.height / 100 })}
      >
        <img src={url} alt="Исходное фото целиком" draggable={false}
          width={source.width} height={source.height} className="h-full w-full select-none" />
      </ReactCrop>}
    </div>
  </div>;
}
