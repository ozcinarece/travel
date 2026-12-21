// #1574 B6: BO'da ada sayfası (#1562, `public/ada/{il}.html`) yalıtılmış iframe'de açılır. `allow-same-origin` YOK: sayfa
// betiği BO kökeninde çalışmaz, yönetici oturumuna (localStorage) ve `window.parent`'a erişemez. Sayfanın kendi kaydı
// (localStorage) try/catch içinde, yalıtılmışken sessizce atlanır. Dış bağlantılar yeni sekmede açılabilsin diye popup izni.
export function IlAdaSayfasi({ adres, baslik, zemin }: { adres: string; baslik: string; zemin: string }) {
  return (
    <iframe
      src={adres}
      title={baslik}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      style={{ border: 0, width: '100%', height: '100%', display: 'block', background: zemin }}
    />
  );
}
