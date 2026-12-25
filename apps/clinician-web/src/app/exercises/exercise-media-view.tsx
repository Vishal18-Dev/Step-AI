interface Props {
  media: { kind: 'image' | 'video'; url: string; description: string };
}

export function ExerciseMediaView({ media }: Props) {
  if (media.kind === 'video') {
    return (
      <video className="media" src={media.url} aria-label={media.description} controls preload="metadata" />
    );
  }
  // The link is signed and expires, so Next.js must not fetch it again and keep a resized copy.
  return <img className="media" src={media.url} alt={media.description} />;
}
