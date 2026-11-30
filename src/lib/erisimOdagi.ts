// #776 inceleme 6: ekran okuyucu odağını bir görünüme taşır (görünüm yoksa ya da yerel tutamak bulunamazsa bir şey yapmaz).
import { AccessibilityInfo, findNodeHandle, type View } from 'react-native';

export function erisimOdagi(gorunum: View | null) {
  const tutamak = gorunum ? findNodeHandle(gorunum) : null;
  if (tutamak != null) AccessibilityInfo.setAccessibilityFocus(tutamak);
}
