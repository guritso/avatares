/**
 * Database model types for avatars
 */
export interface Avatar {
  id: string;
  user_id: string;
  image_url: string;
  mime_type: string;
  size: number;
  width: number;
  height: number;
  is_current: boolean;
  created_at: string;
}

export interface AvatarResponse {
  id: string;
  image_url: string;
  mime_type: string;
  size: number;
  width: number;
  height: number;
  is_current: boolean;
  created_at: string;
}
