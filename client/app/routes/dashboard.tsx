import type { Route } from './+types/dashboard';
import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../contexts/AuthContext';
import type { Avatar } from '../types';
import { Logo } from '../components/Logo';

export function meta({}: Route.MetaArgs) {
  return [
    { title: 'Dashboard | Avatares' },
    { name: 'description', content: 'Manage your avatars' },
  ];
}

const MOCK_AVATARS: Avatar[] = [
  {
    id: '1',
    url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Felix',
    name: 'felix.png',
    createdAt: '2025-01-28',
    isCurrent: true,
  },
  {
    id: '2',
    url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Aneka',
    name: 'aneka.png',
    createdAt: '2025-01-27',
    isCurrent: false,
  },
  {
    id: '3',
    url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Zack',
    name: 'zack.png',
    createdAt: '2025-01-25',
    isCurrent: false,
  },
];

export default function Dashboard() {
  const { user, logout, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [avatars, setAvatars] = useState(MOCK_AVATARS);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentAvatar = avatars.find((a) => a.isCurrent);
  const totalAvatars = avatars.length;

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login');
    }
  }, [user, authLoading, navigate]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleDelete = (id: string) => {
    if (confirm('Delete this avatar permanently?')) {
      setAvatars(avatars.filter((a) => a.id !== id));
    }
  };

  const handleSetCurrent = (id: string) => {
    setAvatars(avatars.map((a) => ({ ...a, isCurrent: a.id === id })));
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
    setUploadProgress(0);
    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev === null || prev >= 100) {
          clearInterval(interval);
          return null;
        }
        return prev + 10;
      });
    }, 100);

    setTimeout(() => {
      const newAvatar = {
        id: Date.now().toString(),
        url: `https://api.dicebear.com/7.x/avataaars/svg?seed=${Date.now()}`,
        name: files[0]?.name || 'new-avatar.png',
        createdAt: new Date().toISOString().split('T')[0],
        isCurrent: false,
      };
      setAvatars((prev) => [newAvatar, ...prev]);
    }, 1000);
  };

  const copyUrl = (url: string) => navigator.clipboard.writeText(url);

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
        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="border border-neutral-800 p-4">
            <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
              Total Avatars
            </p>
            <p className="text-2xl font-medium text-neutral-100">
              {totalAvatars}
            </p>
          </div>
          <div className="border border-neutral-800 p-4">
            <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
              Storage Used
            </p>
            <p className="text-2xl font-medium text-neutral-100">2.4 MB</p>
          </div>
          <div className="border border-neutral-800 p-4">
            <p className="text-xs uppercase tracking-wider text-neutral-500 mb-1">
              Current
            </p>
            <p className="text-sm text-neutral-300 truncate">
              {currentAvatar?.name || 'None'}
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
                className="w-24 h-24 border border-neutral-800 bg-neutral-900"
              />
              <div className="flex-1">
                <p className="text-sm text-neutral-300">{currentAvatar.name}</p>
                <p className="text-xs text-neutral-600 mt-1">
                  Set on {currentAvatar.createdAt}
                </p>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => copyUrl(currentAvatar.url)}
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
          className={`border-2 border-dashed cursor-pointer transition-colors mb-8 ${isDragging ? 'border-emerald-500 bg-neutral-900' : 'border-neutral-800 hover:border-neutral-600'}`}
        >
          <div className="p-8 text-center">
            <svg
              className="w-8 h-8 mx-auto mb-3 text-neutral-600"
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
            <p className="text-sm text-neutral-400">
              Drop files here or click to upload
            </p>
            <p className="text-xs text-neutral-600 mt-2">
              PNG, JPG, GIF up to 5MB
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>
          {uploadProgress !== null && (
            <div className="border-t border-neutral-800">
              <div
                className="h-1 bg-emerald-500 transition-all"
                style={{ width: `${uploadProgress}%` }}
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

        {avatars.length === 0 ? (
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
                  <p className="text-xs text-neutral-600">{avatar.createdAt}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
