import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Lora_700Bold } from '@expo-google-fonts/lora/700Bold';

export const FONT_FILES = { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Lora_700Bold };

/** Lora (a warm book serif) for titles and headings; Inter for everything else. Both are free, open-licence fonts. */
export const F = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  display: 'Lora_700Bold',
  displayBold: 'Lora_700Bold',
};

/** Android needs one font family per weight. */
export function familyForWeight(w: string | number | undefined): string {
  switch (String(w ?? '400')) {
    case '500': return F.medium;
    case '600': return F.semibold;
    case '700': case 'bold': case '800': case '900': return F.bold;
    default: return F.regular;
  }
}
