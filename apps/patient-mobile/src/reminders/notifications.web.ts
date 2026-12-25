import type { Permission } from './notifications';

/** Browsers cannot remind anyone once the page is closed, so the web preview does not try. */
export const readPermission = async (): Promise<Permission> => 'unavailable';
export const askPermission = readPermission;
export const cancelReminders = async (): Promise<void> => undefined;
export const replaceReminders = cancelReminders;
