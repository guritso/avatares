import {
  useState,
  useEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useNavigate } from 'react-router';
import { Layout } from '../components/Layout';
import { Icon } from '../components/Icon';
import { useAuth } from '../contexts/AuthContext';
import { useDraft } from '../studio/Draft';
import { ContactSheet, frameNumber } from '../studio/ContactSheet';
import {
  constrain,
  dimensions,
  exportPng,
  initial,
  inks,
  prints,
  render,
  resolution,
  type Photo,
  type View,
} from '../studio/print';
import '../studio/booth.css';

export const links = () => [
  { rel: 'preload', as: 'image', href: '/prints.webp', type: 'image/webp' },
];

export function meta() {
  return [
    { title: 'Avatares — Photo booth' },
    {
      name: 'description',
      content:
        'Make an avatar from your photo or a screen print. Download the PNG or host it on your own server.',
    },
  ];
}

export default function Home() {
  const { user, loading } = useAuth();
  const { setDraft } = useDraft();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState<HTMLImageElement>();
  const [sheetError, setSheetError] = useState(false);
  const [frame, setFrame] = useState<number | undefined>(0);
  const [custom, setCustom] = useState<Photo>();
  const [view, setView] = useState<View>(initial);
  const [circle, setCircle] = useState(false);
  const [size, setSize] = useState(resolution);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<{
    pointer: number;
    x: number;
    y: number;
    tx: number;
    ty: number;
  } | null>(null);
  const photo: Photo | undefined =
    frame === undefined
      ? custom
      : sheet && { image: sheet, frame, name: prints[frame] };
  const bounds = photo && dimensions(photo, view);
  const canPan = !!bounds && (bounds.dx > 0 || bounds.dy > 0);
  useEffect(() => {
    if (sheetError) return;
    const image = new Image();
    image.onload = () => setSheet(image);
    image.onerror = () => setSheetError(true);
    image.src = '/prints.webp';
    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [sheetError]);
  useEffect(() => {
    if (!canvas.current || !photo) return;
    const target = canvas.current;
    const id = requestAnimationFrame(() => {
      try {
        render(target, photo, view);
      } catch {
        setError('Could not draw this image. Try another photo.');
      }
    });
    return () => cancelAnimationFrame(id);
  }, [sheet, frame, custom, view]);

  function choose(source: number | Photo) {
    if (typeof source === 'number') {
      if (frame === source) return;
      setFrame(source);
    } else {
      if (frame === undefined && source === custom) return;
      setCustom(source);
      setFrame(undefined);
    }
    setView(initial);
    setError('');
  }
  async function open(files: FileList | null) {
    setOver(false);
    if (reading || !files?.length) return;
    const file = files[0];
    if (files.length !== 1) {
      setError('Open one photo at a time.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError(
        'Choose a JPG, PNG or WebP. For animated GIFs, upload directly in My avatars.'
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Choose a photo up to 5 MB.');
      return;
    }
    setReading(true);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      if (image.naturalWidth * image.naturalHeight > 48000000) {
        setError('Choose a photo under 48 megapixels.');
        return;
      }
      choose({ image, name: file.name });
    } catch {
      setError('Could not open this photo. Try another file.');
    } finally {
      URL.revokeObjectURL(url);
      setReading(false);
    }
  }
  function adjust(changes: Partial<View>) {
    if (photo)
      setView((previous) => constrain(photo, { ...previous, ...changes }));
  }
  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (!canPan || !event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      tx: view.x,
      ty: view.y,
    };
    setDragging(true);
  }
  function move(event: PointerEvent<HTMLCanvasElement>) {
    const origin = drag.current;
    if (!origin || origin.pointer !== event.pointerId) return;
    const width = event.currentTarget.getBoundingClientRect().width;
    adjust({
      x: origin.tx + (event.clientX - origin.x) / width,
      y: origin.ty + (event.clientY - origin.y) / width,
    });
  }
  function keydown(event: KeyboardEvent) {
    if (
      !canPan ||
      !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)
    )
      return;
    event.preventDefault();
    const step = event.shiftKey ? 0.1 : 0.015;
    const x =
      event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
    const y =
      event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
    adjust({ x: view.x + x, y: view.y + y });
  }
  function output(download: boolean) {
    if (!canvas.current || !photo) return;
    try {
      // Draw again in case the last drag and the action happened in one frame.
      render(canvas.current, photo, view);
      const image = exportPng(canvas.current, size, circle);
      if (download) {
        const link = document.createElement('a');
        link.href = image;
        link.download = 'avatares-' + size + '.png';
        link.click();
      } else {
        setDraft({ image, size });
        navigate(user ? '/dashboard' : '/login');
      }
    } catch {
      setError('Could not export this photo. Try a smaller image.');
    }
  }
  const ready = !!photo && !reading;
  return (
    <Layout>
      <div
        className="booth"
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          open(e.dataTransfer.files);
        }}
      >
        <section className="contact" aria-label="Sample prints">
          <div className="label row">
            <span>Contact sheet</span>
            <button
              className="tool shuffle"
              aria-label="Shuffle prints"
              title="Shuffle prints"
              disabled={reading || !sheet}
              onClick={() =>
                choose(
                  ((frame ?? -1) +
                    1 +
                    Math.floor(
                      Math.random() *
                        (prints.length - (frame === undefined ? 0 : 1))
                    )) %
                    prints.length
                )
              }
            >
              <Icon name="shuffle" />
            </button>
          </div>
          <ContactSheet
            frame={frame}
            disabled={reading || !sheet}
            choose={choose}
            retry={sheetError ? () => setSheetError(false) : undefined}
          />
          <button
            className="btn open"
            onClick={() => input.current?.click()}
            disabled={reading}
          >
            <Icon name="upload" />
            {reading ? 'Opening…' : 'Open photo'}
          </button>
          <input
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp"
            ref={input}
            onChange={(e) => {
              open(e.target.files);
              e.target.value = '';
            }}
          />
          <small className="fineprint">JPG, PNG, WebP · 5 MB max</small>
          {custom && (
            <div className="row own-photo">
              <button
                onClick={() => choose(custom)}
                title={custom.name}
                aria-pressed={frame === undefined}
              >
                {custom.name}
              </button>
              <button
                className="tool"
                aria-label="Remove open photo"
                onClick={() => {
                  setCustom(undefined);
                  if (frame === undefined) choose(0);
                }}
              >
                <Icon name="close" />
              </button>
            </div>
          )}
        </section>

        <section className="viewfinder" aria-label="Edit photo">
          <div className="row label">
            <span className="exposure">
              {frame === undefined
                ? 'My photo'
                : frameNumber(frame) + ' / ' + prints[frame]}
            </span>
            <div className="tools">
              <button
                className="tool"
                title="Rotate 90°"
                aria-label="Rotate 90°"
                disabled={!photo}
                onClick={() =>
                  adjust({
                    turns: (view.turns + (view.mirrored ? 3 : 1)) % 4,
                    x: -view.y,
                    y: view.x,
                  })
                }
              >
                <Icon name="rotate" />
              </button>
              <button
                className="tool"
                title="Mirror"
                aria-label="Mirror"
                aria-pressed={view.mirrored}
                disabled={!photo}
                onClick={() => adjust({ mirrored: !view.mirrored, x: -view.x })}
              >
                <Icon name="flip" />
              </button>
              <button
                className="tool"
                title="Reset edits"
                aria-label="Reset edits"
                onClick={() => {
                  setView(initial);
                  setCircle(false);
                  setSize(resolution);
                }}
              >
                <Icon name="reset" />
              </button>
            </div>
          </div>
          <div className={'platen' + (over ? ' over' : '')}>
            <div
              className={
                'screen' +
                (circle && photo ? ' round' : '') +
                (dragging ? ' moving' : '')
              }
            >
              {photo ? (
                <canvas
                  tabIndex={0}
                  className={canPan ? 'draggable' : ''}
                  ref={canvas}
                  width={resolution}
                  height={resolution}
                  onKeyDown={keydown}
                  onPointerDown={start}
                  onPointerMove={move}
                  onLostPointerCapture={() => {
                    drag.current = null;
                    setDragging(false);
                  }}
                  aria-label={
                    photo.name +
                    '. Zoom, then drag or use the arrow keys to reposition.'
                  }
                />
              ) : (
                <span className="loading" role="status">
                  {sheetError ? 'Sample prints unavailable' : 'Loading print…'}
                </span>
              )}
            </div>
            <i />
            <i />
            <i />
            <i />
            {over && <div className="drop-message">Drop photo here</div>}
          </div>
          <div className="zoom">
            <button
              className="tool"
              aria-label="Zoom out"
              disabled={!photo || view.zoom <= 1}
              onClick={() => adjust({ zoom: Math.max(1, view.zoom - 0.1) })}
            >
              <Icon name="minus" />
            </button>
            <input
              type="range"
              disabled={!photo}
              aria-label="Zoom"
              aria-valuetext={Math.round(view.zoom * 100) + ' percent'}
              min="1"
              max="4"
              step="0.01"
              value={view.zoom}
              onChange={(e) => adjust({ zoom: Number(e.target.value) })}
            />
            <button
              className="tool"
              aria-label="Zoom in"
              disabled={!photo || view.zoom >= 4}
              onClick={() => adjust({ zoom: Math.min(4, view.zoom + 0.1) })}
            >
              <Icon name="plus" />
            </button>
            <span>{Math.round(view.zoom * 100)}%</span>
          </div>
        </section>

        <section className="settings">
          <div className="booth-title">
            <h1>Photo booth</h1>
            <p>
              Frame your own photo or remix a print. Download it here, or save
              it to get a public avatar link.
            </p>
          </div>
          <fieldset className="ink">
            <legend className="label">Print ink</legend>
            <output>{inks[view.ink].name}</output>
            <div>
              {inks.map(({ name, dark, light }, i) => (
                <button
                  key={name}
                  aria-label={name}
                  title={name}
                  aria-pressed={view.ink === i}
                  disabled={!photo}
                  onClick={() => adjust({ ink: i })}
                >
                  <span
                    style={
                      i
                        ? {
                            background:
                              'linear-gradient(135deg,' +
                              light +
                              ' 50%,' +
                              dark +
                              ' 50%)',
                          }
                        : undefined
                    }
                  />
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="options shape">
            <legend className="label">Shape</legend>
            <div className="switches">
              <button
                title="Square"
                aria-label="Square"
                aria-pressed={!circle}
                onClick={() => setCircle(false)}
              >
                <Icon name="square" />
                Square
              </button>
              <button
                title="Circle"
                aria-label="Circle"
                aria-pressed={circle}
                onClick={() => setCircle(true)}
              >
                <Icon name="circle" />
                Circle
              </button>
            </div>
          </fieldset>
          <fieldset className="options">
            <legend className="label">
              Size <span>(px)</span>
            </legend>
            <div className="switches">
              {[128, 256, 512].map((n) => (
                <button
                  key={n}
                  aria-pressed={size === n}
                  onClick={() => setSize(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="outputs">
            <button
              className="btn primary"
              disabled={!ready}
              onClick={() => output(true)}
            >
              Download PNG <Icon name="download" />
            </button>
            <button
              className="btn save"
              disabled={!ready || loading}
              onClick={() => output(false)}
            >
              Save to library <Icon name="arrow" />
            </button>
          </div>
        </section>
        {error && (
          <div className="row alert toast" role="alert">
            {error}
            <button
              className="tool"
              aria-label="Dismiss"
              onClick={() => setError('')}
            >
              <Icon name="close" />
            </button>
          </div>
        )}
      </div>
    </Layout>
  );
}
