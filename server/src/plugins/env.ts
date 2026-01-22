import env, { FastifyEnvOptions } from '@fastify/env';
import path from 'path';

import fp from 'fastify-plugin'

const options: FastifyEnvOptions = {
    confKey: 'config',
    schema: {
        type: 'object',
        properties: {
            DATABASE_USER: {
                type: 'string'
            },
            DATABASE_PASS: {
                type: 'string'
            },
            DATABASE_NAME: {
                type: 'string',
            },
            DATABASE_HOST: {
                type: 'string'
            },
            DATABASE_PORT: {
                type: 'number'
            },
            JWT_SECRET: {
                type: 'string'
            }
        }
    },
    dotenv: {
        path: path.resolve(process.cwd(), '..', '.env')
    }
}

export default fp(async (fastify) => {
    fastify
        .register(env, options)
        .ready((err) => {
            if (err) console.error(err)
        })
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
        };
    }
}
