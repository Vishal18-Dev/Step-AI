import type { Wording } from '@step-ai/contracts';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Body, ErrorMessage, Heading } from './components';

interface Props {
  sections: Wording['privacy']['sections'];
  isReviewed: boolean;
}

/** Privacy or safety text as the clinic wrote it, marked as a draft until it has been reviewed. */
export function WordingSections({ sections, isReviewed }: Props) {
  const { t } = useTranslation();
  return (
    <>
      {!isReviewed && <ErrorMessage>{t('common.draftWording')}</ErrorMessage>}
      {sections.map(({ heading, text }) => (
        <Fragment key={heading}>
          <Heading>{heading}</Heading>
          <Body>{text}</Body>
        </Fragment>
      ))}
    </>
  );
}
