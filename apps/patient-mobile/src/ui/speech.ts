import * as Speech from 'expo-speech';

/** Says something aloud. The words are always on the screen too, so a phone without a voice is fine. */
export function say(text: string): void {
  hush();
  try {
    Speech.speak(text, { language: 'en-IN', rate: 0.95 });
  } catch {
    // Nothing is lost: the text is on the screen.
  }
}

export function hush(): void {
  void Speech.stop().catch(() => undefined);
}
