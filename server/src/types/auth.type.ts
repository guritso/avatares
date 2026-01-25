import { Type, type Static } from '@sinclair/typebox';

const username = {
  minLength: 3,
  maxLength: 20,
  pattern: '^[a-zA-Z0-9_]+$',
};

const password = {
  minLength: 8,
  maxLength: 32,
  pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)',
};

export const LoginSchema = Type.Object({
  username: Type.String(username),
  password: Type.String(password),
});

export const RegisterSchema = Type.Object({
  username: Type.String(username),
  password: Type.String(password),
  email: Type.String({ format: 'email' }),
});

export type LoginType = Static<typeof LoginSchema>;
export type RegisterType = Static<typeof RegisterSchema>;
