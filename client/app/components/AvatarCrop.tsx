import { useEffect, useRef, useState } from 'react';

export type Crop = { left: number; top: number; size: number };

type Props = {
  file: File;
  onCancel: () => void;
  onSave: (file: File, gifCrop?: Crop) => void;
};

export function AvatarCrop({ file, onCancel, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const [url, setUrl] = useState('');
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0.5, y: 0.5 });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const source = URL.createObjectURL(file);
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [file]);

  const { width, height } = dimensions;
  const size = Math.max(1, Math.round(Math.min(width, height) / zoom));
  const maxX = Math.max(0, width - size);
  const maxY = Math.max(0, height - size);
  const left = Math.round(position.x * maxX);
  const top = Math.round(position.y * maxY);

  async function save() {
    if (!width || !image.current || saving) return;
    setSaving(true);
    setError('');
    try {
      if (file.type === 'image/gif') {
        onSave(file, { left, top, size });
        return;
      }
      if (size === width && size === height) {
        onSave(file);
        return;
      }
      const canvas = document.createElement('canvas');
      // The largest public avatar is 512px. Keep extra detail for downloads.
      canvas.width = canvas.height = Math.min(size, 2048);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error();
      ctx.drawImage(
        image.current,
        left,
        top,
        size,
        size,
        0,
        0,
        canvas.width,
        canvas.height
      );
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, file.type, 0.95)
      );
      if (!blob) throw new Error();
      if (blob.size > 5 * 1024 * 1024) {
        setError('The crop exceeds 5 MB. Zoom in to select a smaller area.');
        return;
      }
      onSave(new File([blob], file.name, { type: blob.type }));
    } catch {
      setError('Could not crop this image.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="crop-avatar-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onCancel();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded border border-neutral-800 bg-neutral-950 p-0 text-neutral-200 shadow-xl backdrop:bg-black/75"
    >
      <div className="space-y-4 p-5">
        <h2
          id="crop-avatar-title"
          className="text-sm font-medium text-neutral-200"
        >
          Crop avatar
        </h2>
        <div
          className="relative mx-auto aspect-square w-full max-w-72 touch-none overflow-hidden rounded bg-neutral-800 cursor-move"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, left, top };
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const scale = size / e.currentTarget.getBoundingClientRect().width;
            const clamp = (n: number) => Math.min(1, Math.max(0, n));
            setPosition({
              x: maxX
                ? clamp(
                    (drag.current.left - (e.clientX - drag.current.x) * scale) /
                      maxX
                  )
                : 0.5,
              y: maxY
                ? clamp(
                    (drag.current.top - (e.clientY - drag.current.y) * scale) /
                      maxY
                  )
                : 0.5,
            });
          }}
        >
          {url && (
            <img
              ref={image}
              src={url}
              alt="Selected crop"
              draggable={false}
              onLoad={(e) =>
                setDimensions({
                  width: e.currentTarget.naturalWidth,
                  height: e.currentTarget.naturalHeight,
                })
              }
              onError={() => setError('Could not open this image.')}
              style={{
                width: (width / size) * 100 + '%',
                left: (-left / size) * 100 + '%',
                top: (-top / size) * 100 + '%',
              }}
              className="pointer-events-none absolute h-auto max-w-none select-none"
            />
          )}
        </div>
        <label className="flex items-center gap-3 text-xs">
          Zoom
          <input
            className="flex-1 accent-emerald-500"
            type="range"
            min="1"
            max="4"
            step="0.01"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>
        {(['x', 'y'] as const).map((axis) => (
          <label key={axis} className="flex items-center gap-3 text-xs">
            {axis === 'x' ? 'Horizontal' : 'Vertical'}
            <input
              className="flex-1 accent-emerald-500"
              type="range"
              min="0"
              max="1"
              step="0.001"
              disabled={!(axis === 'x' ? maxX : maxY)}
              value={position[axis]}
              onChange={(e) =>
                setPosition({ ...position, [axis]: Number(e.target.value) })
              }
            />
          </label>
        ))}
        {error && (
          <p role="alert" className="text-xs text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-neutral-800 pt-4">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="rounded bg-neutral-800/50 px-4 py-2 text-xs font-medium uppercase tracking-wider text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-300 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!width || saving}
            onClick={save}
            className="rounded bg-emerald-500 px-4 py-2 text-xs font-medium uppercase tracking-wider text-neutral-950 transition-colors hover:bg-emerald-400 active:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Crop and upload
          </button>
        </div>
      </div>
    </dialog>
  );
}
