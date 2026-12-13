export const APP_LINK = 'https://github.com/brianjhaase-ai/farm-favorites/releases/latest';

/** The text that goes out in a message or email. The link opens a page with a big "farm-favorites.apk" download. */
export function inviteMessage(fromName?: string | null, code?: string | null): string {
  const who = fromName?.trim() ? `${fromName.trim()} invited you to` : 'Join us on';
  return `${who} Family Favorites, our family recipe box.\n\nAndroid: open this link on your phone and download "farm-favorites.apk", then tap it to install (your phone may ask you to allow installs from your browser, that's fine):\n${APP_LINK}\n\nOnce you're in, tap the people icon, then under "Shared recipe box" type the family code word${code ? `: ${code}` : ''}. Everyone's recipes will show up on your phone.`;
}
