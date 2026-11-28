import { SUPABASE_URL, SUPABASE_KEY } from '../../config.js';
import { createLocalAdapter } from './storageAdapter.js';
import { createSupabaseAdapter } from './supabaseAdapter.js';
import { createClient } from './supabaseClient.js';
import { seed } from './seed.js';

// Có cấu hình Supabase -> dùng chung trên mạng; không có -> demo bằng Local Storage.
export const isCloud = Boolean(SUPABASE_URL && SUPABASE_KEY);
export const client = isCloud ? createClient({ url: SUPABASE_URL, key: SUPABASE_KEY, storage: window.localStorage }) : null;
export const db = isCloud ? createSupabaseAdapter(client) : createLocalAdapter(window.localStorage, seed);
