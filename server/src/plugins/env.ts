import env, { type FastifyEnvOptions } from '@fastify/env';
import path from 'path';
import crypto from 'crypto';
import fp from 'fastify-plugin';

const jwt_default = crypto.randomBytes(32).toString('hex');

const options: FastifyEnvOptions = {
  confKey: 'config',
  ajv: {
    customOptions(validator) {
      validator.opts.useDefaults = 'empty';
      return validator;
    },
  },
  schema: {
    type: 'object',
    properties: {
      DATABASE_USER: {
        type: 'string',
      },
      DATABASE_PASS: {
        type: 'string',
      },
      DATABASE_NAME: {
        type: 'string',
        default: 'postgres',
      },
      DATABASE_HOST: {
        type: 'string',
        default: 'postgres',
      },
      DATABASE_PORT: {
        type: 'number',
        default: 5432,
      },
      JWT_SECRET: {
        type: 'string',
        default: jwt_default,
      },
      JWT_SESSION_EXPIRES_IN: {
        type: 'string',
        default: '15m',
      },
      REFRESH_TOKEN_EXPIRES_IN: {
        type: 'string',
        default: '30d',
      },
      GOOGLE_CLIENT_ID: {
        type: 'string',
      },
      GOOGLE_CLIENT_SECRET: {
        type: 'string',
      },
      GOOGLE_CALLBACK_URL: {
        type: 'string',
      },
      ADMIN_USER_IDS: { type: 'string', default: '' },
      ALLOW_REGISTRATION: {
        type: 'boolean',
        default: false,
      },
    },
    required: ['DATABASE_USER', 'DATABASE_PASS'],
    additionalProperties: false,
  },
  data: Object.fromEntries(
    Object.entries(process.env).map(([key, value]) => [
      key,
      value === '' ? undefined : value,
    ])
  ),
  dotenv: {
    path: path.resolve(process.cwd(), '..', '.env'),
  },
};

export default fp(async (fastify) => {
  fastify.register(env, options);
});

declare module 'fastify' {
  interface FastifyInstance {
    config: {
      DATABASE_USER: string;
      DATABASE_PASS: string;
      DATABASE_NAME: string;
      DATABASE_HOST: string;
      DATABASE_PORT: number;
      JWT_SECRET: string;
      JWT_SESSION_EXPIRES_IN: string;
      REFRESH_TOKEN_EXPIRES_IN: string;
      GOOGLE_CLIENT_ID?: string;
      GOOGLE_CLIENT_SECRET?: string;
      GOOGLE_CALLBACK_URL?: string;
      ADMIN_USER_IDS: string;
      ALLOW_REGISTRATION: boolean;
    };
  }
}
