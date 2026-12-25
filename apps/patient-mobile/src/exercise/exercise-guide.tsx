import type { ExerciseMedia, PrescribedExercise } from '@step-ai/contracts';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet } from 'react-native';
import { Body, Card, ErrorMessage, Heading } from '@/ui/components';
import { Dosage } from './dosage';

/** Everything the clinician wrote about an exercise. Nothing is added for what they left empty. */
export function ExerciseGuide({ exercise }: { exercise: PrescribedExercise }) {
  const { t } = useTranslation();
  return (
    <>
      {exercise.isPlaceholder && <ErrorMessage>{t('exercise.placeholder')}</ErrorMessage>}
      {exercise.media && <Media key={exercise.media.id} media={exercise.media} />}
      <Card>
        <Dosage exercise={exercise} />
      </Card>
      <Body>{exercise.instructions}</Body>
      {exercise.precautions !== null && (
        <Card>
          <Heading>{t('exercise.precautions')}</Heading>
          <Body>{exercise.precautions}</Body>
        </Card>
      )}
    </>
  );
}

function Media({ media }: { media: ExerciseMedia }) {
  const { t } = useTranslation();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (media.kind === 'image' && failedUrl === media.url) {
    return <Body>{t('exercise.pictureOffline', { description: media.description })}</Body>;
  }
  if (media.kind === 'image') {
    return (
      <Image
        source={{ uri: media.url }}
        accessible
        onError={() => setFailedUrl(media.url)}
        accessibilityLabel={media.description}
        resizeMode="contain"
        style={styles.media}
      />
    );
  }
  return (
    <>
      <Video url={media.url} />
      {/* Says in words what the video shows, for anyone who cannot see it. */}
      <Body>{media.description}</Body>
    </>
  );
}

function Video({ url }: { url: string }) {
  // Never starts by itself. The link changes on every refresh, so the first one is kept.
  const [source] = useState(url);
  const player = useVideoPlayer(source);
  return <VideoView player={player} nativeControls contentFit="contain" style={styles.media} />;
}

const styles = StyleSheet.create({
  media: { width: '100%', aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: '#000000' },
});
