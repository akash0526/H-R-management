import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import WebSocket from 'ws';
import type { WebSocketLikeConstructor } from '@supabase/realtime-js';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseKey &&
    !supabaseUrl.includes('your-project-id') &&
    supabaseUrl !== 'https://placeholder.supabase.co' &&
    supabaseKey !== 'your-supabase-service-role-key' &&
    supabaseKey !== 'placeholder-key'
);

if (!isSupabaseConfigured && process.env.NODE_ENV !== 'test') {
  console.warn('⚠️  Missing or placeholder SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in environment.');
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseKey || 'placeholder-key',
  {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { transport: WebSocket as unknown as WebSocketLikeConstructor },
  }
);
