import 'server-only';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.ts';

/** Runtime client: always the restricted DATABASE_URL role, never the migration owner. */
export function createPrisma(connectionString = process.env.DATABASE_URL): PrismaClient {
  if (!connectionString) throw new Error('DATABASE_URL is not set');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

const globalForPrisma = globalThis as unknown as { rospinPrisma?: PrismaClient };
export const prisma: PrismaClient = globalForPrisma.rospinPrisma ?? createPrisma();
if (process.env.NODE_ENV !== 'production') globalForPrisma.rospinPrisma = prisma;

export type Db = PrismaClient;
/** Interactive transaction client, passed to helpers so they join the caller's transaction. */
export type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];
