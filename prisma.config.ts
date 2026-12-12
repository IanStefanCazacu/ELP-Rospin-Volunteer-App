// Prisma CLI configuration. The CLI always uses the MIGRATION (owner) connection;
// the application runtime uses DATABASE_URL (restricted role) via src/server/db.ts.
import { defineConfig } from 'prisma/config';

try { process.loadEnvFile(); } catch { /* no .env file: rely on the real environment */ }

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx --conditions=react-server prisma/seed.ts',
  },
  datasource: {
    url: process.env.MIGRATION_DATABASE_URL ?? '',
  },
});
