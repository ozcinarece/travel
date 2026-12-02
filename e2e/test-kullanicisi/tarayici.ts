// #995 Test kullanıcısı: sayfa açılmadan çalışan betikler (Playwright `addInitScript`). Uygulama koduna dokunmaz.
import type { BrowserContext } from '@playwright/test';

/**
 * 1. Paylaşım: `navigator.share` taklidi. Uygulama web'de paylaşım sayfasını açar; başsız tarayıcıda sayfa yok. Taklit, paylaşılan
 *    metni yalnız sayfanın belleğinde tutar (`__tkPaylasilan`); senaryo davet / paylaşım önizlemesini açmak için oradan okur.
 * 2. Gizleme (KK5): davet ve paylaşım bağlantısı (`/r/…`) ekranda görünürse öğesi bulanıklaştırılır; ekran görüntüsünde ve
 *    videoda okunmaz.
 * 3. Tarayıcının dokunma vurgusu kapatılır (native'de yok; ölçümde "ilk değişiklik" sayılmasın).
 */
function sayfaBetigi() {
  const w = window as unknown as { __tkPaylasilan?: string[] };
  w.__tkPaylasilan = [];
  const paylas = async (veri?: { text?: string; url?: string }) => {
    w.__tkPaylasilan!.push(String(veri?.text ?? veri?.url ?? ''));
  };
  try {
    Object.defineProperty(navigator, 'share', { value: paylas, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
  } catch {
    // tarayıcı izin vermezse uygulama panoya kopyalar; senaryo bunu "paylaşılan metin yok" diye kaydeder
  }
  const DESEN = /\/r\/(?:g\/|h\/)?[A-Za-z0-9_-]{6,}/;
  const bulaniklastir = (el: Element | null) => {
    if (el instanceof HTMLElement && el.style.filter !== 'blur(7px)') el.style.filter = 'blur(7px)';
  };
  const tara = (kok: Node) => {
    if (kok.nodeType === Node.TEXT_NODE) {
      if (DESEN.test((kok as Text).data)) bulaniklastir(kok.parentElement);
      return;
    }
    if (!(kok instanceof Element)) return;
    if (kok instanceof HTMLInputElement || kok instanceof HTMLTextAreaElement) {
      if (DESEN.test(kok.value)) bulaniklastir(kok);
    }
    const yuruyucu = document.createTreeWalker(kok, NodeFilter.SHOW_TEXT);
    for (let n = yuruyucu.nextNode(); n; n = yuruyucu.nextNode()) {
      if (DESEN.test((n as Text).data)) bulaniklastir(n.parentElement);
    }
    kok.querySelectorAll('input, textarea').forEach((g) => {
      if (DESEN.test((g as HTMLInputElement).value)) bulaniklastir(g);
    });
  };
  const izle = () => {
    tara(document.documentElement);
    new MutationObserver((kayitlar) => {
      for (const k of kayitlar) {
        if (k.type === 'characterData') tara(k.target);
        k.addedNodes.forEach(tara);
        if (k.type === 'attributes') tara(k.target);
      }
    }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['value'] });
    document.addEventListener('input', (e) => tara(e.target as Node), true);
  };
  // Tarayıcının dokunma vurgusu (native'de yok) "ilk görünür değişiklik" ölçümünü bozmasın; uygulamanın kendi basılı hali kalır.
  const vurguYok = () => {
    const stil = document.createElement('style');
    stil.textContent = '*{-webkit-tap-highlight-color:transparent!important}';
    (document.head ?? document.documentElement).appendChild(stil);
  };
  const kur = () => {
    vurguYok();
    izle();
  };
  if (document.documentElement) kur();
  else document.addEventListener('DOMContentLoaded', kur);
}

/** Oturumu uygulama açılmadan supabase-js deposuna yazar (yalnız depo boşsa: uygulamanın yenilediği oturum ezilmez). */
function oturumBetigi(a: { anahtar: string; deger: string }) {
  try {
    if (!localStorage.getItem(a.anahtar)) localStorage.setItem(a.anahtar, a.deger);
  } catch {
    // depolama kapalıysa giriş olmaz; 1. senaryo bunu hata olarak kaydeder
  }
}

export async function betikleriKur(baglam: BrowserContext, oturum?: { anahtar: string; deger: string }) {
  await baglam.addInitScript(sayfaBetigi);
  if (oturum) await baglam.addInitScript(oturumBetigi, oturum);
}
