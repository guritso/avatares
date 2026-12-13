import { Link, Navigate } from 'react-router';
import { printFile, useDraft } from '../studio/Draft';
import '../library.css';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Layout, Modal } from '../components/Layout';
import { Icon } from '../components/Icon';
import { AvatarCrop, type Crop } from '../components/AvatarCrop';
import type { Avatar } from '../types';
import { formatBytes, mapApiToAvatar } from '../types/avatar';

export function meta() {
  return [{ title: 'My avatars | Avatares' }];
}
const sizes = [16, 32, 48, 64, 80, 96, 128, 256, 512];

// Keep native lazy loading. If the access cookie expired before the image
// scrolled into view, use the same refresh path as other library requests.
function PrivatePreview({
  item,
  confirming = false,
}: {
  item: Avatar;
  confirming?: boolean;
}) {
  const { apiFetch } = useAuth();
  const [retry, setRetry] = useState(false);
  const [recovered, setRecovered] = useState('');
  const url = item.url + '?preview=1';
  useEffect(() => {
    if (!retry) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    async function recover() {
      const res = await apiFetch(url, { signal: controller.signal });
      if (!res.ok) return;
      const blob = await res.blob();
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setRecovered(objectUrl);
    }
    // If the file is gone, the image's alt text remains available.
    recover().catch(() => {});
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [apiFetch, url, retry]);
  return (
    <img
      className={confirming ? 'portrait' : undefined}
      loading={confirming ? 'eager' : 'lazy'}
      decoding="async"
      src={recovered || url}
      onError={() => setRetry(true)}
      alt={
        confirming
          ? 'Avatar to delete'
          : item.mimeType.split('/')[1] + ' avatar from ' + item.createdAt
      }
    />
  );
}

function Share({ avatar, hash }: { avatar?: Avatar; hash: string }) {
  const [size, setSize] = useState(512);
  const [format, setFormat] = useState('URL');
  const [feedback, setFeedback] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const url = new URL('/avatar/' + hash + '?size=' + size, location.origin)
    .href;
  const code =
    format === 'URL'
      ? url
      : format === 'HTML'
        ? '<img src="' +
          url +
          '" width="' +
          size +
          '" height="' +
          size +
          '" alt="Avatar">'
        : '![Avatar](' + url + ')';
  useEffect(() => {
    setFeedback('');
  }, [code]);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(''), 3000);
    return () => clearTimeout(timer);
  }, [feedback]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setFeedback('Copied!');
    } catch {
      field.current?.select();
      setFeedback('Copy the selected text manually.');
    }
  }
  return (
    <section className={'panel share stack' + (avatar ? '' : ' fallback')}>
      <div className="row">
        <h2>Public avatar</h2>
        <span className="badge">{avatar ? 'Active' : 'Default'}</span>
      </div>
      <div className="frame dots">
        <img
          src={url + '&v=' + (avatar?.id ?? 'default')}
          alt={'Public avatar preview at ' + size + ' pixels'}
          style={{ width: size, maxWidth: '100%' }}
        />
      </div>
      <div className="row">
        <label>
          Size
          <select
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
          >
            {sizes.map((n) => (
              <option key={n} value={n}>
                {n} px
              </option>
            ))}
          </select>
        </label>
        <label>
          Format
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            {['URL', 'HTML', 'Markdown'].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="row share-link">
        <input
          className="snippet"
          ref={field}
          aria-label={'Public ' + format}
          readOnly
          value={code}
          onFocus={(e) => e.target.select()}
        />
        <button
          className="btn primary"
          onClick={copy}
          aria-label={'Copy ' + format}
          title={'Copy ' + format}
        >
          <Icon name={feedback === 'Copied!' ? 'check' : 'copy'} />
          {feedback === 'Copied!' ? feedback : 'Copy'}
        </button>
        <a
          className="icon"
          title="Open public link"
          aria-label="Open public link"
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          <Icon name="external" />
        </a>
      </div>
      <small role="status">
        {feedback ||
          (avatar
            ? 'This link follows your active avatar.'
            : 'This link shows a pattern until you publish an avatar.')}
      </small>
    </section>
  );
}

export default function Dashboard() {
  const { user, loading, apiFetch } = useAuth();
  const { draft, setDraft } = useDraft();
  const [avatars, setAvatars] = useState<Avatar[]>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File>();
  const [drag, setDrag] = useState(false);
  const [deleting, setDeleting] = useState<Avatar>();
  const [sort, setSort] = useState('Newest');
  const input = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => {
    if (!user) return;
    setError('');
    try {
      const res = await apiFetch('/api/avatars');
      if (!res.ok) throw new Error();
      setAvatars((await res.json()).data.map(mapApiToAvatar));
    } catch {
      setError('Could not load your library. Please retry.');
    }
  }, [apiFetch, user]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  function choose(files: FileList | null) {
    if (busy || !files?.length) return;
    const selected = files[0];
    setError('');
    setNotice('');
    if (files.length > 1) setError('Choose one image at a time.');
    else if (!['image/png', 'image/jpeg', 'image/gif'].includes(selected.type))
      setError('Choose a PNG, JPG or GIF.');
    else if (selected.size > 5 * 1024 * 1024)
      setError('Choose an image up to 5 MB.');
    else setFile(selected);
  }
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Request failed. Please retry.'
      );
    } finally {
      setBusy(false);
    }
  }
  function upload(image: File, crop?: Crop, fromBooth = false) {
    setFile(undefined);
    run(async () => {
      const body = new FormData();
      body.append('file', image);
      // Keep the privacy choice shown to the user even when another tab
      // removes the last image while this one is being cropped.
      const query = new URLSearchParams({
        publishIfFirst: String(avatars?.length === 0),
      });
      if (crop) {
        query.set('left', String(crop.left));
        query.set('top', String(crop.top));
        query.set('size', String(crop.size));
      }
      const res = await apiFetch('/api/avatars?' + query, {
        method: 'POST',
        body,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Upload failed.');
      const added = mapApiToAvatar(data.data);
      setAvatars((prev) => [added, ...(prev ?? [])]);
      if (fromBooth) setDraft(null);
      setSort('Newest');
      setNotice(added.isCurrent ? 'Avatar published' : 'Saved to library');
    });
  }
  function change(item: Avatar, remove: boolean) {
    setDeleting(undefined);
    run(async () => {
      const res = await apiFetch(item.url + (remove ? '' : '/current'), {
        method: remove ? 'DELETE' : 'PATCH',
      });
      if (!res.ok)
        throw new Error('Could not update your avatar. Refresh and try again.');
      setAvatars((prev) =>
        remove
          ? prev?.filter((a) => a.id !== item.id)
          : prev?.map((a) => ({ ...a, isCurrent: a.id === item.id }))
      );
      setNotice(remove ? 'Avatar deleted' : 'Avatar published');
    });
  }
  function download(item: Avatar) {
    run(async () => {
      const res = await apiFetch(item.url);
      if (!res.ok) throw new Error('Unable to download this image.');
      const href = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.download = item.name;
      link.href = href;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
    });
  }
  if (loading)
    return (
      <p className="center" role="status">
        Loading…
      </p>
    );
  if (!user) return <Navigate to="/login" replace />;
  const active = avatars?.find((a) => a.isCurrent);
  const sorted = [...(avatars ?? [])];
  if (sort === 'Oldest') sorted.reverse();
  if (sort === 'Largest') sorted.sort((a, b) => b.size - a.size);
  return (
    <Layout>
      <div className="pagehead row library-heading">
        <h1>My avatars</h1>
        {notice ? (
          <span className="success library-status" role="status">
            {notice}
          </span>
        ) : (
          avatars && (
            <p>
              {avatars.length} {avatars.length === 1 ? 'image' : 'images'} ·{' '}
              {formatBytes(avatars.reduce((sum, a) => sum + a.size, 0))}
            </p>
          )
        )}
      </div>
      {draft && avatars && (
        <section className="pending">
          <img
            width={draft.size}
            height={draft.size}
            src={draft.image}
            alt="Your booth print"
          />
          <div>
            <h2>Save this print?</h2>
            <p>
              {draft.size} × {draft.size} PNG ·{' '}
              {avatars.length
                ? 'This stays private until you set it active.'
                : 'Your first avatar will be public.'}
            </p>
          </div>
          <div className="actions">
            <button
              className="btn small"
              disabled={busy}
              onClick={() => setDraft(null)}
            >
              Discard
            </button>
            <button
              className="btn primary small"
              disabled={busy}
              onClick={() => upload(printFile(draft), undefined, true)}
            >
              {busy ? 'Saving…' : 'Save print'} <Icon name="check" />
            </button>
          </div>
        </section>
      )}
      {error && (
        <div className={avatars ? 'row alert toast' : 'row alert'} role="alert">
          {error}
          <button
            className="btn small"
            onClick={() => (avatars ? setError('') : load())}
          >
            {avatars ? 'Dismiss' : 'Retry'}
          </button>
        </div>
      )}
      {!avatars ? (
        !error && <p role="status">Loading library…</p>
      ) : (
        <div className="workspace">
          <Share avatar={active} hash={user.email_hash} />
          <div className="library stack">
            <section className="panel add">
              <div className="row">
                <h2>Add an avatar</h2>
                <Link to="/" className="textlink">
                  Photo booth <Icon name="arrow" />
                </Link>
              </div>
              <button
                className={'drop dots ' + (drag ? 'over' : '')}
                onClick={() => input.current?.click()}
                aria-busy={busy}
                disabled={busy}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  choose(e.dataTransfer.files);
                }}
              >
                <Icon name="upload" />
                <b role="status">
                  {busy ? 'Working…' : 'Drop or click to upload'}
                </b>
                <small>PNG, JPG or GIF · Up to 5 MB</small>
              </button>
              <input
                ref={input}
                type="file"
                hidden
                accept="image/png,image/jpeg,image/gif"
                onChange={(e) => {
                  choose(e.target.files);
                  e.target.value = '';
                }}
              />
              <small>
                {!avatars.length
                  ? 'Your first avatar goes public automatically.'
                  : 'New uploads stay private until selected.'}
              </small>
            </section>
            {avatars.length > 0 && (
              <section className="panel stack">
                <div className="row">
                  <h2>Library</h2>
                  <select
                    aria-label="Sort library"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    {['Newest', 'Oldest', 'Largest'].map((label) => (
                      <option key={label}>{label}</option>
                    ))}
                  </select>
                </div>
                {!active && (
                  <p>Select “Set active” to replace the default pattern.</p>
                )}
                <div className="tiles">
                  {sorted.map((item) => (
                    <article className="tile" key={item.id}>
                      <PrivatePreview item={item} />
                      <small>
                        {item.createdAt} · {formatBytes(item.size)}
                      </small>
                      <div className="row">
                        {item.isCurrent ? (
                          <span className="badge">Active</span>
                        ) : (
                          <button
                            className="textlink"
                            disabled={busy}
                            onClick={() => change(item, false)}
                          >
                            Set active
                          </button>
                        )}
                        <button
                          className="icon"
                          disabled={busy}
                          aria-label="Download"
                          title="Download"
                          onClick={() => download(item)}
                        >
                          <Icon name="download" />
                        </button>
                        <button
                          className="icon"
                          disabled={busy}
                          aria-label="Delete"
                          title="Delete"
                          onClick={() => setDeleting(item)}
                        >
                          <Icon name="trash" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}
      {file && (
        <AvatarCrop
          file={file}
          onSave={upload}
          onCancel={() => setFile(undefined)}
        />
      )}
      {deleting && (
        <Modal title="Delete avatar?" close={() => setDeleting(undefined)}>
          <PrivatePreview item={deleting} confirming />
          <p>
            This permanently deletes the image.
            {deleting.isCurrent
              ? ' Your public link will show a placeholder until you select another avatar.'
              : ''}
          </p>
          <div className="actions">
            <button className="btn" onClick={() => setDeleting(undefined)}>
              Cancel
            </button>
            <button
              className="btn danger"
              onClick={() => change(deleting, true)}
            >
              Delete avatar
            </button>
          </div>
        </Modal>
      )}
    </Layout>
  );
}
