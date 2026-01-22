import fp from 'fastify-plugin';
import postgres, { PostgresPluginOptions } from '@fastify/postgres';

export default fp<PostgresPluginOptions>(async (fastify) => {
    const {
        DATABASE_USER,
        DATABASE_PASS,
        DATABASE_NAME,
        DATABASE_HOST,
        DATABASE_PORT
    } = fastify.config;

    fastify.register(postgres, {
        host: DATABASE_HOST,
        port: DATABASE_PORT,
        user: DATABASE_USER,
        password: DATABASE_PASS,
        database: DATABASE_NAME
    });
});
