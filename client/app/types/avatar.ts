export interface AvatarApiResponse {
  id: string;
  image_url: string;
  mime_type: string;
  size: number;
  width: number;
  height: number;
  is_current: boolean;
  created_at: string;
}

export interface Avatar {
  id: string;
  url: string;
  name: string;
  size: number;
  mimeType: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface UploadProgress {
  status: 'idle' | 'uploading' | 'complete' | 'error';
  message?: string;
}

export function mapApiToAvatar(api: AvatarApiResponse): Avatar {
  return {
    id: api.id,
    url: `/api/avatars/${api.id}`,
    name: api.image_url,
    size: api.size,
    mimeType: api.mime_type,
    createdAt: new Date(api.created_at).toLocaleDateString(undefined, {
      dateStyle: 'medium',
    }),
    isCurrent: api.is_current,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}
