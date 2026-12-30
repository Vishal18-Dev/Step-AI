/**
 * Day and time as on the reader's own clock. For text that appears only after a click: a page drawn on
 * the server would use the server's timezone and then disagree with the browser.
 */
export const localMoment = () =>
  ({
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }) as const;
