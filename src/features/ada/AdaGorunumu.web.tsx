// #1562: web'de ada sayfası aynı kökenden iframe ile açılır.
export function AdaGorunumu({ adres, zemin }: { adres: string; zemin: string }) {
  return <iframe src={adres} title="3B harita" style={{ border: 0, width: '100%', height: '100%', display: 'block', background: zemin }} />;
}
