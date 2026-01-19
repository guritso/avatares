import Fastify from 'fastify';
import cors from '@fastify/cors';
import { pingRoutes } from './routes/ping.js';

const fastify = Fastify({
  logger: true,
});

const start = async () => {
  await fastify.register(cors, {
    origin: true, // dev
    credentials: true,
  });

  fastify.register(pingRoutes);
  try {
    const port = Number(process.env.PORT) || 3331;
    const host = process.env.HOST || '0.0.0.0';
    
    await fastify.listen({ port, host });
    console.log(`server: http://${host}:${port}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
