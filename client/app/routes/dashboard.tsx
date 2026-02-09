import type { Route } from './+types/dashboard';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../contexts/AuthContext';
import type { Avatar, AvatarApiResponse, UploadProgress } from '../types';
import { mapApiToAvatar, formatBytes } from '../types/avatar';
import { Logo } from '../components/Logo';

export function meta({}: Route.MetaArgs) {
  return [
    { title: 'Dashboard | Avatares' },
    { name: 'description', content: 'Manage your avatars' },
  ];
}

export default function Dashboard() {
  const { user, logout, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress>({
    progress: 0,
    status: 'idle',
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentAvatar = avatars.find((a) => a.isCurrent);
  const totalAvatars = avatars.length;
  const totalStorage = avatars.reduce((acc, a) => acc + a.size, 0);

  // Fetch avatars from API
  const fetchAvatars = useCallback(async () => {
    try {
      setError(null);
      const response = await fetch('/api/avatars', {
        credentials: 'include',
      });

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
  }, [navigate]);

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

  // Delete avatar
  const handleDelete = async (id: string) => {
    if (!confirm('Delete this avatar permanently?')) return;

    try {
      const response = await fetch(`/api/avatars/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to delete avatar');
      }

      setAvatars(avatars.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error deleting avatar');
    }
  };

  // Set avatar as current
  const handleSetCurrent = async (id: string) => {
    try {
      const response = await fetch(`/api/avatars/${id}/current`, {
        method: 'PATCH',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to set avatar as current');
      }

      setAvatars(avatars.map((a) => ({ ...a, isCurrent: a.id === id })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error setting avatar');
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

  // Upload avatar
  const handleUpload = async (files: FileList) => {
    const file = files[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setUploadProgress({
        progress: 0,
        status: 'error',
        message: 'Invalid file type. Allowed: PNG, JPG, GIF',
      });
      setTimeout(
        () => setUploadProgress({ progress: 0, status: 'idle' }),
        3000
      );
      return;
    }

    // Validate file size (5MB max)
    if (file.size > 5 * 1024 * 1024) {
      setUploadProgress({
        progress: 0,
        status: 'error',
        message: 'File too large. Maximum size: 5MB',
      });
      setTimeout(
        () => setUploadProgress({ progress: 0, status: 'idle' }),
        3000
      );
      return;
    }

    setUploadProgress({ progress: 0, status: 'uploading' });

    try {
      const formData = new FormData();
      formData.append('file', file);

      // Create XMLHttpRequest for progress tracking
      const xhr = new XMLHttpRequest();

      const uploadPromise = new Promise<AvatarApiResponse>(
        (resolve, reject) => {
          xhr.upload.addEventListener('progress', (e) => {
            if (e.lengthComputable) {
              const progress = Math.round((e.loaded / e.total) * 100);
              setUploadProgress({ progress, status: 'uploading' });
            }
          });

          xhr.addEventListener('load', () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              const data = JSON.parse(xhr.responseText);
              if (data.status === 'ok') {
                resolve(data.data);
              } else {
                reject(new Error(data.message || 'Upload failed'));
              }
            } else {
              reject(new Error('Upload failed'));
            }
          });

          xhr.addEventListener('error', () =>
            reject(new Error('Upload failed'))
          );
          xhr.addEventListener('abort', () =>
            reject(new Error('Upload cancelled'))
          );

          xhr.open('POST', '/api/avatars');
          xhr.withCredentials = true;
          xhr.send(formData);
        }
      );

      const newAvatar = await uploadPromise;
      setUploadProgress({ progress: 100, status: 'complete' });

      // Add new avatar to list
      setAvatars((prev) => [mapApiToAvatar(newAvatar), ...prev]);

      // Reset progress after delay
      setTimeout(
        () => setUploadProgress({ progress: 0, status: 'idle' }),
        1500
      );
    } catch (err) {
      setUploadProgress({
        progress: 0,
        status: 'error',
        message: err instanceof Error ? err.message : 'Upload failed',
      });
      setTimeout(
        () => setUploadProgress({ progress: 0, status: 'idle' }),
        3000
      );
    }

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const copyUrl = async (url: string) => {
    const fullUrl = `${window.location.origin}${url}`;
    await navigator.clipboard.writeText(fullUrl);
  };

  const copyPublicUrl = async () => {
    if (!user) return;
    const publicUrl = `${window.location.origin}/avatar/${user.email_hash}`;
    await navigator.clipboard.writeText(publicUrl);
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-neutral-950 text-neutral-200 flex items-center justify-center">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 bg-emerald-500 animate-pulse" />
          <span className="text-sm text-neutral-500">Loading...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-200">
      <header className="border-b border-neutral-800">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Logo className="w-5 h-5 text-emerald-500" />
            <span className="text-lg tracking-tight font-medium text-neutral-100">
              AVATARES
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-neutral-500">{user.username}</span>
            <button
              onClick={handleLogout}
              className="text-xs uppercase tracking-wider text-neutral-500 hover:text-neutral-300 transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        {error && (
          <div className="mb-6 p-4 border border-red-900/50 bg-red-950/20 text-red-400 text-sm">
            {error}
            <button
              onClick={() => setError(null)}
              className="ml-4 text-red-500 hover:text-red-300"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="border border-neutral-800 p-4">
            <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
              Total Avatars
            </p>
            <p className="text-2xl font-medium text-neutral-100">
              {loading ? '-' : totalAvatars}
            </p>
          </div>
          <div className="border border-neutral-800 p-4">
            <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
              Storage Used
            </p>
            <p className="text-2xl font-medium text-neutral-100">
              {loading ? '-' : formatBytes(totalStorage)}
            </p>
          </div>
          <div className="border border-neutral-800 p-4">
            <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
              Current
            </p>
            <p className="text-sm text-neutral-300 truncate">
              {loading ? '-' : currentAvatar?.name || 'None'}
            </p>
          </div>
        </div>

        {currentAvatar && (
          <div className="border border-neutral-800 p-6 mb-8">
            <p className="text-xs uppercase tracking-wider text-neutral-500 mb-4">
              Currently Active
            </p>
            <div className="flex items-center gap-6">
              <img
                src={currentAvatar.url}
                alt="Current"
                className="w-24 h-24 border border-neutral-800 bg-neutral-900 object-cover"
              />
              <div className="flex-1">
                <p className="text-sm text-neutral-300">{currentAvatar.name}</p>
                <p className="text-xs text-neutral-600 mt-1">
                  {formatBytes(currentAvatar.size)} - {currentAvatar.createdAt}
                </p>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={copyPublicUrl}
                    className="text-xs uppercase tracking-wider px-3 py-1.5 border border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200 transition-colors"
                  >
                    Copy URL
                  </button>
                  <a
                    href={currentAvatar.url}
                    download
                    className="text-xs uppercase tracking-wider px-3 py-1.5 border border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200 transition-colors"
                  >
                    Download
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed cursor-pointer transition-colors mb-8 ${
            isDragging
              ? 'border-emerald-500 bg-neutral-900'
              : uploadProgress.status === 'error'
                ? 'border-red-500/50'
                : 'border-neutral-800 hover:border-neutral-600'
          }`}
        >
          <div className="p-8 text-center">
            <svg
              className={`w-8 h-8 mx-auto mb-3 ${
                uploadProgress.status === 'error'
                  ? 'text-red-500'
                  : 'text-neutral-600'
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="square"
                strokeLinejoin="miter"
                strokeWidth={1.5}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
            {uploadProgress.status === 'error' ? (
              <p className="text-sm text-red-400">{uploadProgress.message}</p>
            ) : uploadProgress.status === 'uploading' ? (
              <p className="text-sm text-neutral-400">
                Uploading... {uploadProgress.progress}%
              </p>
            ) : uploadProgress.status === 'complete' ? (
              <p className="text-sm text-emerald-400">Upload complete!</p>
            ) : (
              <>
                <p className="text-sm text-neutral-400">
                  Drop files here or click to upload
                </p>
                <p className="text-xs text-neutral-600 mt-2">
                  PNG, JPG, GIF up to 5MB
                </p>
              </>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/gif"
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>
          {uploadProgress.status === 'uploading' && (
            <div className="border-t border-neutral-800">
              <div
                className="h-1 bg-emerald-500 transition-all"
                style={{ width: `${uploadProgress.progress}%` }}
              />
            </div>
          )}
        </div>

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm uppercase tracking-wider text-neutral-500">
            Your Avatars
          </h2>
          <span className="text-xs text-neutral-600">{totalAvatars} total</span>
        </div>

        {loading ? (
          <div className="border border-neutral-800 p-12 text-center">
            <div className="flex items-center justify-center gap-3">
              <div className="w-2 h-2 bg-emerald-500 animate-pulse" />
              <span className="text-neutral-500">Loading avatars...</span>
            </div>
          </div>
        ) : avatars.length === 0 ? (
          <div className="border border-neutral-800 p-12 text-center">
            <p className="text-neutral-500">No avatars yet</p>
            <p className="text-xs text-neutral-600 mt-2">
              Upload your first avatar above
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {avatars.map((avatar) => (
              <div
                key={avatar.id}
                className={`group border ${avatar.isCurrent ? 'border-emerald-500' : 'border-neutral-800 hover:border-neutral-600'} transition-colors`}
              >
                <div className="aspect-square relative bg-neutral-900 overflow-hidden">
                  <img
                    src={avatar.url}
                    alt={avatar.name}
                    className="w-full h-full object-cover"
                  />
                  {avatar.isCurrent && (
                    <div className="absolute top-2 left-2 px-2 py-1 bg-emerald-500 text-neutral-950 text-xs font-medium">
                      ACTIVE
                    </div>
                  )}
                  <div className="absolute inset-0 bg-neutral-950/90 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                    {!avatar.isCurrent && (
                      <button
                        onClick={() => handleSetCurrent(avatar.id)}
                        className="text-xs uppercase tracking-wider px-3 py-1.5 bg-emerald-500 text-neutral-950 hover:bg-emerald-400 transition-colors"
                      >
                        Set Active
                      </button>
                    )}
                    <button
                      onClick={() => copyUrl(avatar.url)}
                      className="text-xs uppercase tracking-wider px-3 py-1.5 border border-neutral-600 text-neutral-300 hover:border-neutral-400 transition-colors"
                    >
                      Copy URL
                    </button>
                    <a
                      href={avatar.url}
                      download
                      className="text-xs uppercase tracking-wider px-3 py-1.5 border border-neutral-600 text-neutral-300 hover:border-neutral-400 transition-colors"
                    >
                      Download
                    </a>
                    <button
                      onClick={() => handleDelete(avatar.id)}
                      className="text-xs uppercase tracking-wider px-3 py-1.5 border border-red-900/50 text-red-400 hover:border-red-500 hover:text-red-300 transition-colors mt-2"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className="p-2 border-t border-neutral-800">
                  <p className="text-xs text-neutral-400 truncate">
                    {avatar.name}
                  </p>
                  <p className="text-xs text-neutral-600">
                    {formatBytes(avatar.size)} - {avatar.createdAt}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
