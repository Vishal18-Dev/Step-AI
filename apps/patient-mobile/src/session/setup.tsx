import type { Onboarding, Wording } from '@step-ai/contracts';
import { createContext, type PropsWithChildren, use, useCallback, useEffect, useMemo, useState } from 'react';
import type { ApiFailure } from '@/api/client';
import { acceptPrivacy, fetchOnboarding, fetchWording } from '@/api/patient-api';
import { useSession } from './session';

type SetupState =
  | { status: 'loading' }
  | { status: 'unavailable'; error: ApiFailure['error'] }
  | { status: 'ready'; onboarding: Onboarding; wording: Wording };

interface Setup {
  state: SetupState;
  retry: () => void;
  /** Resolves to an error to show, or null once the server has recorded the acceptance. */
  accept: () => Promise<ApiFailure['error'] | null>;
}

const SetupContext = createContext<Setup | null>(null);

export function useSetup(): Setup {
  const setup = use(SetupContext);
  if (!setup) throw new Error('useSetup must be used inside SetupProvider');
  return setup;
}

async function readSetup(patientId: string): Promise<SetupState> {
  const [onboarding, wording] = await Promise.all([fetchOnboarding(patientId), fetchWording()]);
  if ('error' in onboarding) return { status: 'unavailable', error: onboarding.error };
  if ('error' in wording) return { status: 'unavailable', error: wording.error };
  return { status: 'ready', onboarding: onboarding.data, wording: wording.data };
}

/** What the app must know about a signed-in patient before it shows them any exercise. */
export function SetupProvider({ patientId, children }: PropsWithChildren<{ patientId: string }>) {
  const { signOut } = useSession();
  const [state, setState] = useState<SetupState>({ status: 'loading' });

  const refresh = useCallback(() => {
    void readSetup(patientId).then((result) => {
      if (result.status === 'unavailable' && result.error === 'signedOut') void signOut();
      else setState(result);
    });
  }, [patientId, signOut]);

  useEffect(refresh, [refresh]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    refresh();
  }, [refresh]);

  const accept = useCallback(async () => {
    if (state.status !== 'ready') return 'failed';
    const result = await acceptPrivacy(patientId, state.wording.privacy.version);
    if ('data' in result) {
      setState({ ...state, onboarding: result.data });
      return null;
    }
    if (result.error === 'signedOut') await signOut();
    // The notice changed while it was open. Show the new one.
    if (result.error === 'refused') refresh();
    return result.error;
  }, [patientId, refresh, signOut, state]);

  const setup = useMemo(() => ({ state, retry, accept }), [state, retry, accept]);
  return <SetupContext value={setup}>{children}</SetupContext>;
}
