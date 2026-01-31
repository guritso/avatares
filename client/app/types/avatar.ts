export interface Avatar {
  id: string;
  url: string;
  name: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface UploadProgress {
  progress: number;
  status: 'idle' | 'uploading' | 'complete' | 'error';
}
