import type React from 'react';
import type { View } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { recipeToHtml, recipeToText } from './format';
import type { Recipe } from './types';

/** Render the card to a PDF and open the share sheet (Messages, email, etc.). PDFs open on any phone. */
export async function sharePdf(r: Recipe): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: recipeToHtml(r), width: 612, height: 792 });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Share ${r.title}`, UTI: 'com.adobe.pdf' });
}

/** Plain-text share: pastes straight into a text message, readable everywhere. */
export async function shareText(r: Recipe): Promise<void> {
  await Share.share({ message: recipeToText(r), title: r.title });
}

/** Open the system print dialog. */
export async function printCard(r: Recipe): Promise<void> {
  await Print.printAsync({ html: recipeToHtml(r) });
}

/** Share the card as a picture: the most reliable attachment in a text message. */
export async function shareImage(card: React.ComponentRef<typeof View>, title: string): Promise<void> {
  const uri = await captureRef(card, { format: 'jpg', quality: 0.92, result: 'tmpfile' });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', dialogTitle: `Share ${title}` });
}
