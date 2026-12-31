import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

export const candle = '10000000-0000-4000-8000-000000000001';
export const mug = '10000000-0000-4000-8000-000000000002';
export const admin = '20000000-0000-4000-8000-000000000001';
export const otherUser = '20000000-0000-4000-8000-000000000002';

export async function openDatabase() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
  `);
  for (const file of ['migrations/001_giftcart.sql','migrations/002_cart_operations.sql','seed.sql']) {
    await db.exec(await readFile(new URL('../supabase/' + file, import.meta.url), 'utf8'));
  }
  return db;
}
