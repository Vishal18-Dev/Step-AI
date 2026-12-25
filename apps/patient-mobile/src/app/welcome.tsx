import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '@/session/session';
import { useSetup } from '@/session/setup';
import { Body, Button, Card, Choice, ErrorMessage, Heading, Screen, Title } from '@/ui/components';
import { WordingSections } from '@/ui/wording-sections';

/** The first thing a new patient sees. Shown again if the privacy notice changes. */
export default function WelcomeScreen() {
  const { t } = useTranslation();
  const { signOut } = useSession();
  const { state, accept } = useSetup();
  const [agreed, setAgreed] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (state.status !== 'ready') return null;
  const { onboarding, wording } = state;

  async function submit() {
    setWorking(true);
    const problem = await accept();
    // Without a problem, this screen has already been replaced by Home.
    if (!problem) return;
    setWorking(false);
    setAgreed(false);
    setError(t(problem === 'refused' ? 'welcome.changed' : 'welcome.notSaved'));
  }

  return (
    <Screen>
      <Title>{t('welcome.title', { name: onboarding.displayName })}</Title>
      <Card>
        <Heading>{t('welcome.details')}</Heading>
        <Body>{t('profile.nameIs', { name: onboarding.displayName })}</Body>
        <Body>{t('profile.timezoneIs', { timezone: onboarding.timezone })}</Body>
        {onboarding.clinicians.length > 0 && (
          <Body>{t('profile.clinicianIs', { names: onboarding.clinicians.join(', ') })}</Body>
        )}
        <Body>{t('welcome.detailsWrong')}</Body>
      </Card>
      <Card>
        <Heading>{t('welcome.privacy')}</Heading>
        <WordingSections sections={wording.privacy.sections} isReviewed={wording.isReviewed} />
      </Card>
      <Choice
        kind="checkbox"
        label={t('welcome.agree')}
        selected={agreed}
        onPress={() => setAgreed(!agreed)}
      />
      {error && <ErrorMessage>{error}</ErrorMessage>}
      <Button
        label={working ? t('common.working') : t('welcome.continue')}
        disabled={!agreed || working}
        onPress={() => void submit()}
      />
      <Button quiet label={t('profile.signOut')} onPress={() => void signOut()} />
    </Screen>
  );
}
