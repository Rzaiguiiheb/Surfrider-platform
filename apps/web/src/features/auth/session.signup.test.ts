import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  signUp: vi.fn(),
  getSession: vi.fn(),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth }) }));

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://test.supabase.co');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
});
afterEach(() => vi.unstubAllEnvs());

describe('account creation', () => {
  it('does not authenticate a user whose email still needs confirmation', async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: 'new-user' }, session: null }, error: null });
    const { signUp, getProfile, getSyncSession } = await import('./session');
    expect(await signUp('surfer@example.test', 'password123')).toBe('confirm-email');
    expect(auth.signUp).toHaveBeenCalledWith({ email: 'surfer@example.test', password: 'password123' });
    expect(getProfile()).toBeNull();
    expect(await getSyncSession()).toBeNull();
  });

  it('activates the real session if the provider signs the new user in', async () => {
    const user = { id: 'new-user' };
    const session = { user, access_token: 'test-token', expires_at: Math.floor(Date.now() / 1000) + 600 };
    auth.signUp.mockResolvedValue({ data: { user, session }, error: null });
    auth.getSession.mockResolvedValue({ data: { session }, error: null });
    const { signUp, getProfile, getSyncSession } = await import('./session');
    expect(await signUp('surfer@example.test', 'password123')).toBe('signed-in');
    expect(getProfile()).toEqual({ accountId: 'new-user', authenticated: true });
    expect(await getSyncSession()).toEqual({ accountId: 'new-user', accessToken: 'test-token' });
  });

  it('does not authenticate on a provider error', async () => {
    auth.signUp.mockResolvedValue({ data: { user: null, session: null }, error: new Error('disabled') });
    const { signUp, getProfile } = await import('./session');
    await expect(signUp('surfer@example.test', 'password123')).rejects.toThrow('Sign-up failed.');
    expect(getProfile()).toBeNull();
  });
});
