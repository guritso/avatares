import type { Route } from './+types/dashboard';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../contexts/AuthContext';
import type { Avatar, AvatarApiResponse, UploadProgress } from '../types';
import { mapApiToAvatar, formatBytes } from '../types/avatar';
import { AvatarCrop, type Crop } from '../components/AvatarCrop';
import { Logo } from '../components/Logo';

const publicSizes = [16, 32, 48, 64, 80, 96, 128, 256, 512];
const maxPublicSize = Math.max(...publicSizes);

export function meta({}: Route.MetaArgs) {
  return [
    { title: 'Dashboard | Avatares' },
    { name: 'description', content: 'Manage your avatars' },
  ];
}

const UploadIcon = () => (
  <svg
    className="w-5 h-5"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
    />
  </svg>
);

const CheckIcon = () => (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={3}
      d="M5 13l4 4L19 7"
    />
  </svg>
);

const CopyIcon = () => (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
    />
  </svg>
);

const DownloadIcon = () => (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
    />
  </svg>
);

const TrashIcon = () => (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
    />
  </svg>
);

const CloseIcon = () => (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M6 18L18 6M6 6l12 12"
    />
  </svg>
);

function LazyAvatarImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const [visible, setVisible] = useState(false);
  const placeholderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (visible || !placeholderRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '150px' }
    );

    observer.observe(placeholderRef.current);
    return () => observer.disconnect();
  }, [visible]);

  if (!visible) {
    return <div ref={placeholderRef} className={`${className} bg-neutral-800`} />;
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={className}
    />
  );
}

export default function Dashboard() {
  const { user, logout, loading: authLoading, apiFetch } = useAuth();
  const navigate = useNavigate();
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress>({

    status: 'idle',
  });
  useEffect(() => {
    if (uploadProgress.status !== 'complete' && uploadProgress.status !== 'error') return;
    const timer = setTimeout(
      () => setUploadProgress({ status: 'idle' }),
      uploadProgress.status === 'complete' ? 1000 : 4000
    );
    return () => clearTimeout(timer);
  }, [uploadProgress]);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadedId, setDownloadedId] = useState<string | null>(null);
  const [publicSize, setPublicSize] = useState(maxPublicSize);
  const [copiedUrl, setCopiedUrl] = useState('');
  const publicUrlInput = useRef<HTMLInputElement>(null);
  const publicUrl = user
    ? new URL(`/avatar/${user.email_hash}?size=${publicSize}`, window.location.origin).href
    : '';
  const copiedPublic = copiedUrl !== '' && copiedUrl === publicUrl;
  useEffect(() => {
    if (!copiedUrl) return;
    const timeout = setTimeout(() => setCopiedUrl(''), 2000);
    return () => clearTimeout(timeout);
  }, [copiedUrl]);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentAvatar = avatars.find((a) => a.isCurrent);
  const totalAvatars = avatars.length;
  const totalStorage = avatars.reduce((acc, a) => acc + a.size, 0);

  const fetchAvatars = useCallback(async () => {
    try {
      setError(null);
      const response = await apiFetch('/api/avatars');

      if (!response.ok) {
        if (response.status === 401) {
          navigate('/login');
          return;
        }
        throw new Error('Failed to fetch avatars');
      }

      const data = await response.json();
      if (data.status === 'ok') {
        const mapped = data.data.map((a: AvatarApiResponse) =>
          mapApiToAvatar(a)
        );
        setAvatars(mapped);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading avatars');
    } finally {
      setLoading(false);
    }
  }, [navigate, apiFetch]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login');
      return;
    }
    if (user) {
      fetchAvatars();
    }
  }, [user, authLoading, navigate, fetchAvatars]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this avatar?')) return;

    try {
      const response = await apiFetch(`/api/avatars/${id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        if (response.status === 401) {
          navigate('/login');
          return;
        }
        throw new Error('Failed to delete');
      }
      setAvatars(avatars.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error deleting');
      setTimeout(() => setError(null), 3000);
    }
  };

  const handleSetCurrent = async (id: string) => {
    try {
      const response = await apiFetch(`/api/avatars/${id}/current`, {
        method: 'PATCH',
      });

      if (!response.ok) {
        if (response.status === 401) {
          navigate('/login');
          return;
        }
        throw new Error('Failed to set current');
      }
      setAvatars(avatars.map((a) => ({ ...a, isCurrent: a.id === id })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
      setTimeout(() => setError(null), 3000);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => setIsDragging(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleUpload(e.dataTransfer.files);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) handleUpload(e.target.files);
  };

  const handleUpload = (files: FileList) => {
    const file = files[0];
    if (!file || uploadProgress.status === 'uploading') return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setUploadProgress({

        status: 'error',
        message: 'PNG, JPG, GIF only',
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setUploadProgress({ status: 'error', message: 'Max 5MB' });
      return;
    }

    setPendingFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const uploadCrop = async (file: File, crop?: Crop) => {
    setPendingFile(null);
    setUploadProgress({
      status: 'uploading',
      message: crop ? 'Uploading and cropping animated GIF…' : 'Uploading avatar…',
    });

    try {
      const formData = new FormData();
      formData.append('file', file);

      const url = crop ? `/api/avatars?left=${crop.left}&top=${crop.top}&size=${crop.size}` : '/api/avatars';
      const response = await apiFetch(url, {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();
      if (!response.ok || data.status !== 'ok') {
        if (response.status === 401) {
          navigate('/login');
          return;
        }
        throw new Error(data.message || 'Upload failed');
      }

      const newAvatar = data.data as AvatarApiResponse;
      setUploadProgress({ status: 'complete' });
      setAvatars((prev) => [mapApiToAvatar(newAvatar), ...prev]);
    } catch (err) {
      setUploadProgress({

        status: 'error',
        message: err instanceof Error ? err.message : 'Upload failed',
      });
    }

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const copyUrl = async (url: string, id: string) => {
    const fullUrl = `${window.location.origin}${url}`;
    await navigator.clipboard.writeText(fullUrl);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const copyPublicUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedUrl(publicUrl);
    } catch {
      publicUrlInput.current?.select();
      setError('Select and copy the public URL manually.');
    }
  };

  const handleDownload = (id: string) => {
    setDownloadedId(id);
    setTimeout(() => setDownloadedId(null), 2000);
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-neutral-950 text-neutral-200 flex items-center justify-center">
        <div className="w-5 h-5 border-2 border-neutral-700 border-t-emerald-500 rounded animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-200 overflow-x-hidden">
      {/* Header */}
      <header className="border-b border-neutral-800/50">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3">
            <Logo className="w-5 h-5 text-emerald-500" />
            <span className="text-base font-medium tracking-wide text-neutral-300">
              avatares
            </span>
          </Link>
          <div className="flex items-center justify-between sm:justify-end gap-4 w-full sm:w-auto min-w-0">
            <span className="text-sm text-neutral-500 truncate">
              {user.username}
            </span>
            <button
              onClick={handleLogout}
              className="text-xs uppercase tracking-wider text-neutral-600 hover:text-neutral-400 transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-4 py-6 sm:py-8">
        {/* Error */}
        {error && (
          <div className="mb-5 flex items-center justify-between p-3 bg-red-950/20 border border-red-900/30 rounded">
            <span className="text-sm text-red-400">{error}</span>
            <button
              onClick={() => setError(null)}
              className="text-red-500/70 hover:text-red-400 p-1"
            >
              <CloseIcon />
            </button>
          </div>
        )}

        {/* Main Grid */}
        <div className="grid lg:grid-cols-5 gap-4 sm:gap-6">
          {/* Left: Current Avatar & Upload */}
          <div className="lg:col-span-2 space-y-5 min-w-0">
            {/* Current Avatar - maior */}
            {currentAvatar ? (
              <div className="bg-neutral-900/30 border border-neutral-800/50 rounded p-4 sm:p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-2.5 h-2.5 rounded bg-emerald-500" />
                  <span className="text-xs uppercase tracking-wider text-emerald-500/80 font-medium">
                    Active
                  </span>
                </div>

                <div className="flex flex-col items-start gap-3">
                  <div
                    className="relative mx-auto grid aspect-square w-full place-items-center overflow-hidden rounded border border-neutral-700 bg-neutral-950"
                    style={{ maxWidth: maxPublicSize }}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 100 100"
                      className="absolute inset-0 h-full w-full stroke-neutral-700"
                    >
                      <path
                        d="M0 0L100 100M100 0L0 100"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                    <img
                      key={`${currentAvatar.id}-${publicSize}`}
                      src={`${publicUrl}&v=${currentAvatar.id}`}
                      alt={`Public avatar preview at ${publicSize} pixels`}
                      decoding="async"
                      style={{ width: `${(publicSize / maxPublicSize) * 100}%` }}
                      className="absolute aspect-square bg-neutral-900 object-contain ring-1 ring-neutral-500"
                    />
                  </div>
                  <div className="w-full min-w-0">
                    <p className="text-sm text-neutral-300 truncate font-medium">
                      {currentAvatar.name}
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                      {formatBytes(currentAvatar.size)} ·{' '}
                      {currentAvatar.createdAt}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <label className="text-xs text-neutral-400">
                    Size
                    <select
                      value={publicSize}
                      onChange={(e) => {
                        setPublicSize(Number(e.target.value));
                        setCopiedUrl('');
                      }}
                      className="mt-1 block rounded border border-neutral-700 bg-neutral-900 px-2 py-2 text-neutral-200"
                    >
                      {publicSizes.map((size) => (
                        <option key={size} value={size}>{size} px</option>
                      ))}
                    </select>
                  </label>
                  <label className="min-w-0 flex-1 text-xs text-neutral-400">
                    Public URL
                    <input ref={publicUrlInput} readOnly value={publicUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      className="mt-1 block w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-2 text-neutral-200"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-2 mt-5">
                  <button
                    onClick={copyPublicUrl}
                    className={`flex items-center gap-2 px-4 py-2 text-xs uppercase tracking-wider rounded transition-all ${
                      copiedPublic
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-neutral-800/50 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-300'
                    }`}
                  >
                    {copiedPublic ? <CheckIcon /> : <CopyIcon />}
                    {copiedPublic ? 'Copied!' : 'Copy URL'}
                  </button>
                  <a
                    href={currentAvatar.url}
                    download
                    onClick={() => handleDownload(currentAvatar.id)}
                    className={`flex items-center gap-2 px-4 py-2 text-xs uppercase tracking-wider rounded transition-all ${
                      downloadedId === currentAvatar.id
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-neutral-800/50 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-300'
                    }`}
                  >
                    {downloadedId === currentAvatar.id ? (
                      <CheckIcon />
                    ) : (
                      <DownloadIcon />
                    )}
                    {downloadedId === currentAvatar.id
                      ? 'Downloaded!'
                      : 'Download'}
                  </a>
                </div>
              </div>
            ) : (
              <div className="bg-neutral-900/30 border border-neutral-800/50 rounded p-12 text-center">
                <p className="text-sm text-neutral-500">No active avatar</p>
                <p className="text-xs text-neutral-600 mt-2">
                  Upload one below
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={uploadProgress.status === 'uploading'}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={(e) => {
                e.currentTarget.focus();
                fileInputRef.current?.click();
              }}
              className={`relative w-full text-left cursor-pointer rounded border-2 border-dashed transition-all ${
                isDragging
                  ? 'border-emerald-500/50 bg-emerald-950/10'
                  : uploadProgress.status === 'error'
                    ? 'border-red-500/30 bg-red-950/5'
                    : uploadProgress.status === 'complete'
                      ? 'border-emerald-500/30 bg-emerald-950/10'
                      : 'border-neutral-800/50 bg-neutral-900/20 hover:border-neutral-700 hover:bg-neutral-900/40'
              }`}
            >
              <div className="p-5 flex items-center gap-4">
                <div
                  className={`p-3 rounded ${
                    uploadProgress.status === 'error'
                      ? 'bg-red-950/30 text-red-500'
                      : uploadProgress.status === 'complete'
                        ? 'bg-emerald-950/30 text-emerald-500'
                        : uploadProgress.status === 'uploading'
                          ? 'bg-emerald-950/30 text-emerald-500'
                          : 'bg-neutral-800/50 text-neutral-500'
                  }`}
                >
                  <UploadIcon />
                </div>

                <div className="flex-1 min-w-0">
                  {uploadProgress.status === 'uploading' ? (
                    <p role="status" className="flex items-center gap-2 text-sm text-neutral-300 font-medium">
                      <span aria-hidden="true" className="h-3 w-3 rounded-full border border-emerald-500 border-r-transparent motion-safe:animate-spin" />
                      {uploadProgress.message}
                    </p>
                  ) : uploadProgress.status === 'error' ? (
                    <p className="text-sm text-red-400">
                      {uploadProgress.message}
                    </p>
                  ) : uploadProgress.status === 'complete' ? (
                    <p className="text-sm text-emerald-400 font-medium">
                      Uploaded!
                    </p>
                  ) : (
                    <>
                      <p className="text-sm text-neutral-300 font-medium">
                        Drop or click to upload
                      </p>
                      <p className="text-xs text-neutral-600 mt-1">
                        PNG, JPG, GIF · Max 5MB
                      </p>
                    </>
                  )}
                </div>
              </div>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/gif"
              onChange={handleFileSelect}
              className="hidden"
            />
            {pendingFile && (
              <AvatarCrop
                file={pendingFile}
                onCancel={() => setPendingFile(null)}
                onSave={uploadCrop}
              />
            )}

            {/* Stats - maior */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-neutral-900/20 border border-neutral-800/30 rounded p-4">
                <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
                  Avatars
                </p>
                <p className="text-2xl font-semibold text-neutral-200">
                  {loading ? '-' : totalAvatars}
                </p>
              </div>
              <div className="bg-neutral-900/20 border border-neutral-800/30 rounded p-4">
                <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
                  Storage
                </p>
                <p className="text-2xl font-semibold text-neutral-200">
                  {loading ? '-' : formatBytes(totalStorage)}
                </p>
              </div>
            </div>
          </div>

          {/* Right: Avatar Grid */}
          <div className="lg:col-span-3 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-sm font-medium text-neutral-400">Library</h2>
              <span className="text-xs text-neutral-600">
                {avatars.length} items
              </span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center h-64 border border-neutral-800/30 rounded bg-neutral-900/10">
                <div className="w-6 h-6 border-2 border-neutral-700 border-t-emerald-500 rounded animate-spin" />
              </div>
            ) : avatars.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 border-2 border-dashed border-neutral-800/50 rounded bg-neutral-900/10">
                <UploadIcon />
                <p className="text-sm text-neutral-500 mt-3">No avatars yet</p>
                <p className="text-xs text-neutral-600 mt-1">
                  Upload your first avatar
                </p>
              </div>
            ) : (
              <div
                className="grid gap-2 sm:gap-3"
                style={{
                  gridTemplateColumns: 'repeat(auto-fill, min(100%, 150px))',
                }}
              >
                {avatars.map((avatar) => (
                  <div
                    key={avatar.id}
                    className={`group relative aspect-square rounded border overflow-hidden ${
                      avatar.isCurrent
                        ? 'border-emerald-500/50 ring-1 ring-emerald-500/20'
                        : 'border-neutral-800/50 hover:border-neutral-700'
                    }`}
                  >
                    <LazyAvatarImage
                      src={avatar.url}
                      alt={avatar.name}
                      className="w-full h-full object-cover"
                    />

                    {avatar.isCurrent && (
                      <div className="absolute top-2 left-2 p-1 bg-emerald-500 rounded">
                        <CheckIcon />
                      </div>
                    )}

                    {/* Hover Actions */}
                    <div className="absolute inset-0 bg-neutral-950/90 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                      {!avatar.isCurrent && (
                        <button
                          onClick={() => handleSetCurrent(avatar.id)}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs uppercase tracking-wider bg-emerald-500 text-neutral-950 rounded hover:bg-emerald-400 transition-colors font-medium"
                        >
                          <CheckIcon /> Set Active
                        </button>
                      )}
                      <div className="flex gap-2">
                        <button
                          onClick={() => copyUrl(avatar.url, avatar.id)}
                          className={`p-2 rounded transition-all ${
                            copiedId === avatar.id
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-neutral-800/80 text-neutral-400 hover:bg-neutral-700 hover:text-neutral-200'
                          }`}
                          title={
                            copiedId === avatar.id ? 'Copied!' : 'Copy URL'
                          }
                        >
                          {copiedId === avatar.id ? (
                            <CheckIcon />
                          ) : (
                            <CopyIcon />
                          )}
                        </button>
                        <a
                          href={avatar.url}
                          download
                          onClick={() => handleDownload(avatar.id)}
                          className={`p-2 rounded transition-all ${
                            downloadedId === avatar.id
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-neutral-800/80 text-neutral-400 hover:bg-neutral-700 hover:text-neutral-200'
                          }`}
                          title={
                            downloadedId === avatar.id
                              ? 'Downloaded!'
                              : 'Download'
                          }
                        >
                          {downloadedId === avatar.id ? (
                            <CheckIcon />
                          ) : (
                            <DownloadIcon />
                          )}
                        </a>
                        <button
                          onClick={() => handleDelete(avatar.id)}
                          className="p-2 bg-neutral-800/80 text-red-400 hover:bg-red-950/50 hover:text-red-300 rounded transition-colors"
                          title="Delete"
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </div>

                    {/* Info Bar */}
                    <div className="absolute bottom-0 left-0 right-0 px-2.5 py-2 bg-gradient-to-t from-neutral-950/95 to-transparent">
                      <p className="text-[10px] text-neutral-400 truncate">
                        {formatBytes(avatar.size)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
