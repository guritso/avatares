import { join } from 'node:path';
import AutoLoad, { type AutoloadPluginOptions } from '@fastify/autoload';
import type {
  FastifyPluginAsync,
  FastifyServerOptions,
  FastifyError,
} from 'fastify';

export interface AppOptions
  extends FastifyServerOptions, Partial<AutoloadPluginOptions> {}
// Pass --options via CLI arguments in command to enable these options.
const options: AppOptions = {
  trustProxy: true,
};

const app: FastifyPluginAsync<AppOptions> = async (
  fastify,
  opts
): Promise<void> => {
  // handler error custom code
  fastify.setErrorHandler<FastifyError>((error, request, reply) => {
    if (error.validation) {
      fastify.log.info({ validation: error.validation }, error.message);

      return reply.status(400).send({
        status: 'error',
        message: error.message,
      });
    }

    fastify.log.error(error);
    reply.send(error);
  });
  // Do not touch the following lines

  // This loads all plugins defined in plugins
  // those should be support plugins that are reused
  // through your application
  // eslint-disable-next-line no-void
  void fastify.register(AutoLoad, {
    dir: join(__dirname, 'plugins'),
    options: opts,
  });

  // This loads all plugins defined in routes
  // define your routes in one of these
  // eslint-disable-next-line no-void
  void fastify.register(AutoLoad, {
    dir: join(__dirname, 'routes'),
    ignorePattern: /^.*\/public\/.*$/,
    options: {
      ...opts,
      prefix: '/api',
    },
  });

  // Public routes (no /api prefix)
  // eslint-disable-next-line no-void
  void fastify.register(AutoLoad, {
    dir: join(__dirname, 'routes', 'public'),
    options: {
      ...opts,
      prefix: '/avatar',
    },
  });
};

export default app;
export { app, options };
