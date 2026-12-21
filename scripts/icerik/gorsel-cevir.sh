#!/usr/bin/env bash
# #882 KK2 / #1318 / #1574 B2d: indirilen görselleri secret'sız ve AYRI kullanıcıyla (nobody) WebP'ye çevirir. icerik.yml ve
# yer-foto-kuyruk.yml aynı betiği çalıştırır (adımın env'inde secret yok). Ortam: KAPAK_DIZIN (ham/ → webp/), KENAR (px).
# Adım sonunda nobody'nin bütün süreçleri öldürülür; sonraki secret'lı adımın sürecine (/proc/<pid>/environ) erişemez.
set -euo pipefail
: "${KAPAK_DIZIN:?KAPAK_DIZIN gerekli}" "${KENAR:?KENAR gerekli}"
KOK="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# nobody ev dizinine erişemeyebilir: işlenecek her şey /tmp altında, okunur; çıktı yalnız nobody'nin dizininde.
ISLE=$(mktemp -d /tmp/kapak-isle.XXXXXX) && chmod 755 "$ISLE"
cp "$KOK/sharp/package.json" "$KOK/sharp/package-lock.json" "$KOK/gorsel-isle.cjs" "$ISLE/"
(cd "$ISLE" && npm ci --ignore-scripts --omit=dev --no-audit --no-fund > /dev/null)
mkdir -p "$ISLE/ham" "$ISLE/webp" && cp -r "$KAPAK_DIZIN/ham/." "$ISLE/ham/" 2>/dev/null || true
chmod -R a+rX "$ISLE" && sudo chown nobody "$ISLE/webp"
sudo -u nobody env -i PATH="$PATH" "$(command -v node)" "$ISLE/gorsel-isle.cjs" "$ISLE" "$ISLE/ham" "$ISLE/webp" "$KENAR"
# #891 KK5: tek pkill, o anda çatallanan bir süreci kaçırabilir; birkaç kez öldürülür, hâlâ süreç varsa adım düşer
# (sonraki secret'lı adım çalışmasın).
for i in 1 2 3 4 5; do
  sudo pkill -9 -u nobody || true
  sleep 0.2
  pgrep -u nobody -r R,S,D,T,t > /dev/null || break
done
# Yalnız canlı süreçler (R/S/D, durdurulmuş T/t dahil): öldürülmüş ama henüz toplanmamış zombi (Z) bir şey çalıştıramaz.
if pgrep -u nobody -r R,S,D,T,t > /dev/null; then echo "::error::nobody kullanıcısının süreçleri durdurulamadı"; exit 1; fi
# #891 KK5: yalnız düz dosyalar kopyalanır (nobody'nin bıraktığı sembolik bağ ya da dizin hat dizinine girmez).
mkdir -p "$KAPAK_DIZIN/webp"
find "$ISLE/webp" -maxdepth 1 -type f -name '*.webp' -exec cp -- {} "$KAPAK_DIZIN/webp/" \;
