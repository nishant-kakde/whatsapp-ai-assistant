import fs from 'node:fs';
import path from 'node:path';
import { pool } from './pool';

export async function migrate(): Promise<void> {
  const schemaPath = path.resolve(process.cwd(), 'sql/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(sql);
  console.log('Database schema is up to date');
}

// Allow `npm run db:migrate`
if (require.main === module) {
  migrate()
    .then(() => pool.end())
    .catch((err) => {
      console.error('Migration failed', err);
      process.exit(1);
    });
}
