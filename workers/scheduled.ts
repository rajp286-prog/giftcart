type ExpiryEnv = {
  APP_MODE?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
};

export default {
  async scheduled(_event: ScheduledController, env: ExpiryEnv) {
    if (env.APP_MODE !== 'staging') return;
    const key = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!env.SUPABASE_URL || !key) throw new Error('Staging database is not configured');
    const response = await fetch(new URL('/rest/v1/rpc/gc_expire', env.SUPABASE_URL), {
      method: 'POST',
      headers: {
        apikey: key,
        ...(key.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + key }),
        'Content-Type': 'application/json',
      },
      body: '{}',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('GiftCart reservation expiry failed');
  },
};
