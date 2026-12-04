import { supabase } from '@/integrations/supabase/client';
export const ACCOUNT_SCOPE_KEY = 'invflow.accountScope';
/** UI selection only: database policies validate every access, regardless of this value. */
export async function activeAccountId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('Sign in to continue');
  return sessionStorage.getItem(ACCOUNT_SCOPE_KEY) || data.user.id;
}
