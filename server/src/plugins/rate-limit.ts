import fp from 'fastify-plugin';
import rateLimit from '@fastify/rate-limit';
import { type FastifyRateLimitOptions } from '@fastify/rate-limit';

export default fp<FastifyRateLimitOptions>(async (fastify) => {
  fastify.register(rateLimit, {
    global: true,
    max: 60,
    timeWindow: '1 minute',
    keyGenerator: (request) => {
      // prioritize X-Real-IP (Securely set by Nginx)
      const realIp = request.headers['x-real-ip'];
      if (typeof realIp === 'string') {
        return realIp;
      }
      // default fallback
      return request.ip;
    },
  });
});
