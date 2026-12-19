import { createClient } from '@supabase/supabase-js';

let supabaseClient = null;

function getServerSupabaseClient() {
  const url = (process.env.PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '').trim();
  const anonKey = (process.env.PUBLIC_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !anonKey) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseClient;
}

/**
 * Broadcasts a lightweight non-sensitive Realtime notification so authorized
 * browser clients refresh their authenticated conversation immediately.
 * Never includes phone numbers, UPI IDs, OTPs, or private credentials.
 */
export async function broadcastChatSignal({ conversationId, recipientUserId, messageId, senderId, createdAt }) {
  const client = getServerSupabaseClient();
  if (!client) return false;

  const payload = {
    conversationId,
    messageId,
    senderId,
    createdAt,
  };

  try {
    const convChannel = client.channel(`onpay:chat:conv:${conversationId}`);
    await convChannel.httpSend('new_message', payload);
    if (recipientUserId) {
      const userChannel = client.channel(`onpay:chat:user:${recipientUserId}`);
      await userChannel.httpSend('new_message', payload);
    }
    return true;
  } catch (err) {
    console.warn('[ONPay Realtime] Broadcast signal skipped:', err instanceof Error ? err.message : String(err));
    return false;
  }
}
