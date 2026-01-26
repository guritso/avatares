import fp from 'fastify-plugin';
import rateLimit from '@fastify/rate-limit';
import { type FastifyRateLimitOptions } from '@fastify/rate-limit';

export default fp<FastifyRateLimitOptions>(async (fastify) => {
  fastify.register(rateLimit, {
    global: true,
    max: 60,
    timeWindow: "1 minute",
    keyGenerator: (request) => {
      // first try to get the IP from X-Forwarded-For
      const forwardedFor = request.headers['x-forwarded-for'];
      if (typeof forwardedFor === 'string') {
        return forwardedFor.split(',')[0].trim();
      } else if (Array.isArray(forwardedFor)) {
        return forwardedFor[0].trim();
      }
      // fallback to X-Real-IP
      const realIp = request.headers['x-real-ip'];
      if (typeof realIp === 'string') {
        return realIp;
      }
      // default fallback
      return request.ip;
    },
  });
});
