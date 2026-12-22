// #1574 B6: BO'da ada sayfası yalıtılmış iframe'de açılır. `allow-same-origin` YOK: sayfa betiği BO kökeninde çalışmaz,
// yönetici oturumuna (localStorage) ve `window.parent`'a erişemez. Sayfanın kendi kaydı (localStorage) try/catch içinde,
// yalıtılmışken sessizce atlanır. Dış bağlantılar yeni sekmede açılabilsin diye popup izni.
// #1574 B6b: kovadan gelen sayfa (Storage HTML'i sayfa olarak sunmuyor) metin olarak verilir ve `srcdoc` ile aynı yalıtımla açılır.
export function IlAdaSayfasi({ adres, html, baslik, zemin }: { adres?: string; html?: string; baslik: string; zemin: string }) {
  return (
    <iframe
      {...(html !== undefined ? { srcDoc: html } : { src: adres })}
      title={baslik}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      style={{ border: 0, width: '100%', height: '100%', display: 'block', background: zemin }}
    />
  );
}
