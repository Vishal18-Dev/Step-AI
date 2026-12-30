import type { Me } from '@step-ai/contracts';
import { createContext, type PropsWithChildren, use, useCallback, useEffect, useMemo, useState } from 'react';
import {
  changePassword as requestPasswordChange,
  type ChangePasswordError,
  fetchMe,
  requestToken,
  revokeToken,
  type SignInError,
} from '@/api/session-api';
import { forgetCopies } from '@/offline/cache';
import { tokenStore } from './token-store';

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  /** There is a saved session, but the server could not be asked about it. */
  | { status: 'unreachable' }
  | { status: 'signed-in'; me: Me };

interface Session {
  state: SessionState;
  signIn: (email: string, password: string) => Promise<SignInError | null>;
  /** Signs out every other device. This phone stays signed in. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<ChangePasswordError | null>;
  signOut: () => Promise<void>;
  retry: () => void;
}

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = use(SessionContext);
  if (!session) throw new Error('useSession must be used inside SessionProvider');
  return session;
}

/** The signed-in patient, or null while nobody is signed in. */
export function usePatientId(): string | null {
  const { state } = useSession();
  return state.status === 'signed-in' ? state.me.patientId : null;
}

async function restoreSession(): Promise<SessionState> {
  const token = await tokenStore.read();
  if (!token) return { status: 'signed-out' };
  const me = await fetchMe(token);
  if (me === 'unreachable') return { status: 'unreachable' };
  if (me === 'signed-out' || me.role !== 'patient') {
    await tokenStore.clear();
    return { status: 'signed-out' };
  }
  return { status: 'signed-in', me };
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  const restore = useCallback(() => {
    void restoreSession()
      .catch((): SessionState => ({ status: 'signed-out' }))
      .then(setState);
  }, []);

  useEffect(restore, [restore]);

  const signIn = useCallback(async (email: string, password: string): Promise<SignInError | null> => {
    const result = await requestToken(email, password);
    if ('error' in result) return result.error;

    const me = await fetchMe(result.token);
    if (me === 'unreachable') return 'unreachable';
    if (me === 'signed-out') return 'failed';
    if (me.role !== 'patient') {
      await revokeToken(result.token);
      return 'notAPatient';
    }
    await tokenStore.write(result.token);
    setState({ status: 'signed-in', me });
    return null;
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const token = await tokenStore.read();
    if (!token) return 'failed';
    const result = await requestPasswordChange(token, { currentPassword, newPassword });
    if ('error' in result) return result.error;
    await tokenStore.write(result.token);
    return null;
  }, []);

  const signOut = useCallback(async () => {
    const token = await tokenStore.read();
    await tokenStore.clear();
    setState({ status: 'signed-out' });
    // What was not sent yet stays, encrypted, until this patient signs in here again.
    await forgetCopies().catch(() => undefined);
    if (token) await revokeToken(token);
  }, []);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    restore();
  }, [restore]);

  const session = useMemo(
    () => ({ state, signIn, changePassword, signOut, retry }),
    [state, signIn, changePassword, signOut, retry],
  );
  return <SessionContext value={session}>{children}</SessionContext>;
}
