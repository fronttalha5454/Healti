import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/coach/db/schema.ts',
  out: './drizzle',
});
