import IORedis from 'ioredis';
import { config } from './config';

/** BullMQ workers require maxRetriesPerRequest to be null. */
export function createRedis(): IORedis {
  return new IORedis(config.REDIS_URL, { maxRetriesPerRequest: null });
}
