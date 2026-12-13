import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type React from 'react';
import type { View } from 'react-native';
import { Share } from 'react-native';
import RNShare from 'react-native-share';
import { captureRef } from 'react-native-view-shot';
import { recipeToHtml, recipeToText, shareCaption } from './format';
import { photoDataUri } from './photos';
import { inviteMessage } from './invite';
import type { Recipe } from './types';

/**
 * Send a file together with a short message ("Here's the recipe for ..."), so the person
 * who gets it knows what it is. Falls back to a plain file share if that isn't possible.
 */
async function shareFile(uri: string, mimeType: string, title: string): Promise<void> {
  try {
    await RNShare.open({ url: uri, type: mimeType, message: shareCaption(title), title: `Share ${title}`, subject: title, failOnCancel: false });
  } catch (e) {
    // The person closed the share sheet: not an error.
    if (/cancel|did not share|dismiss/i.test(String((e as Error)?.message ?? e))) return;
    if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
    await Sharing.shareAsync(uri, { mimeType, dialogTitle: `Share ${title}` });
  }
}

/** Render the card to a PDF and share it with a message. */
export async function sharePdf(r: Recipe, handwriting?: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: recipeToHtml(r, handwriting ? await photoDataUri(handwriting) : undefined), width: 612, height: 792 });
  await shareFile(uri, 'application/pdf', r.title);
}

/** Plain-text share: pastes straight into a text message, readable everywhere. */
export async function shareText(r: Recipe): Promise<void> {
  await Share.share({ message: recipeToText(r), title: r.title });
}

/** Open the system print dialog. */
export async function printCard(r: Recipe, handwriting?: string): Promise<void> {
  await Print.printAsync({ html: recipeToHtml(r, handwriting ? await photoDataUri(handwriting) : undefined) });
}

/** Share the card as a picture with a message: the most reliable attachment in a text message. */
export async function shareImage(card: React.ComponentRef<typeof View>, title: string): Promise<void> {
  const uri = await captureRef(card, { format: 'jpg', quality: 0.92, result: 'tmpfile' });
  await shareFile(uri, 'image/jpeg', title);
}

/** Opens the phone's share sheet with the invite, so it can go by text, email or any chat app. */
export async function inviteFamily(fromName?: string | null, code?: string | null): Promise<void> {
  await Share.share({ message: inviteMessage(fromName, code), title: 'Join Family Favorites' });
}
