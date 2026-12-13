// #776 inceleme 6: ekran okuyucu odağını bir görünüme taşır (görünüm yoksa ya da yerel tutamak bulunamazsa bir şey yapmaz).
// #943: web'de `findNodeHandle` yok (react-native-web fırlatır); orada görünüm DOM öğesidir ve `focus()` ekran okuyucuyu da
// taşır (`preventScroll`: yay oturmadan verilen odak, taşması gizli atayı kaydırmasın). Bütün çağrı yerleri bu tek yoldan
// geçer; ekran içinde ayrıca web atlaması yazılmaz.
import { AccessibilityInfo, findNodeHandle, Platform, type View } from 'react-native';

export function erisimOdagi(gorunum: View | null) {
  if (!gorunum) return;
  if (Platform.OS === 'web') {
    (gorunum as unknown as { focus?: (o?: { preventScroll?: boolean }) => void }).focus?.({ preventScroll: true });
    return;
  }
  const tutamak = findNodeHandle(gorunum);
  if (tutamak != null) AccessibilityInfo.setAccessibilityFocus(tutamak);
}
