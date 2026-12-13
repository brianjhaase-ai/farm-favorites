import type React from 'react';
import type { View } from 'react-native';
import { recipeToHtml, recipeToText } from './format';
import { photoDataUri } from './photos';
import { inviteMessage } from './invite';
import type { Recipe } from './types';

/** Open the browser's print dialog for a recipe; "Save as PDF" is one of its choices. */
async function printHtml(html: string): Promise<void> {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  frame.srcdoc = html;
  await new Promise<void>((done) => { frame.onload = () => done(); setTimeout(done, 3000); });
  frame.contentWindow?.focus();
  frame.contentWindow?.print();
  setTimeout(() => frame.remove(), 60_000);
}

export async function sharePdf(r: Recipe, handwriting?: string): Promise<void> {
  await printHtml(recipeToHtml(r, handwriting ? await photoDataUri(handwriting) : undefined));
}

/** Plain-text share: the phone's share sheet when the browser has one, otherwise copy to the clipboard. */
export async function shareText(r: Recipe): Promise<void> {
  const text = recipeToText(r);
  const nav = globalThis.navigator;
  if (nav.share) {
    try { await nav.share({ title: r.title, text }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  await nav.clipboard.writeText(text);
  globalThis.alert('Recipe copied. Paste it into a message.');
}

export async function printCard(r: Recipe, handwriting?: string): Promise<void> {
  await printHtml(recipeToHtml(r, handwriting ? await photoDataUri(handwriting) : undefined));
}

/** The picture option is hidden on the web, where it is not supported. */
export async function shareImage(_card: React.ComponentRef<typeof View>, _title: string): Promise<void> {
  throw new Error('Sending as a picture is not available in the web app. Use PDF or plain text.');
}


export async function inviteFamily(fromName?: string | null, code?: string | null): Promise<void> {
  const text = inviteMessage(fromName, code);
  const nav = globalThis.navigator;
  if (nav.share) {
    try { await nav.share({ title: 'Join Family Favorites', text }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  await nav.clipboard.writeText(text);
}
