export interface User {
  id: string;
  username: string;
  email: string;
  email_hash: string;
}

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<{ error?: string }>;
  loginWithGoogle: () => void;
  register: (
    username: string,
    email: string,
    password: string
  ) => Promise<{ error?: string }>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  apiFetch: (
    input: RequestInfo | URL,
    init?: RequestInit
  ) => Promise<Response>;
}
