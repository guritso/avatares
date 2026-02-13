/**
 * Database model types for users
 */
export interface User {
  id: string;
  username: string;
  email: string;
  email_hash: string;
  password_hash: string;
  last_login: string | null;
  created_at: string;
}
