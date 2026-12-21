-- Ece 20 Aralık: Bitlis'in dört küçük camisi (Gökmeydan, Sultaniye, Hacı Begiye, Kureyşi) öneri olarak çıkmasın; listede kalsın
-- ve haritada görünsün. "İleride kişinin neleri gezip neleri gezmek istemediğini sorarak plan oluşturtacağız, listemizden
-- silinmesin."
--
-- Yol: satırlar silinmez, `gorunur = false` (BO › İl önerileri'ndeki "Gizle" ile aynı). Uygulamada öneri listesinde ve bizim
-- pinimizde görünmezler; BO listesinde kalırlar. Haritada Google'ın kendi yer katmanında (#1565: her haritada açık) cami
-- olarak görünmeye devam ederler. Eşleme: il + ad, yoksa OSM ya da place_id (BO'da ad değişmiş olabilir). Satır yoksa (taslak
-- yeniden yüklendiyse) hiçbir şey olmaz.
update public.il_oneriler
set gorunur = false
where il_slug = 'bitlis'
  and gorunur
  and (
    ad in ('Gökmeydan Camii', 'Sultaniye Camii', 'Hacı Begiye Camii', 'Kureyşi Camii')
    or osm in ('way/1376065847', 'way/1375779022')
    or place_id in ('ChIJfVUQn7EnDUARlSePxpYEyM8', 'ChIJG_-pXQEhDUARVMll-AiJodY', 'ChIJPxGQaU0hDUAR-kGD2DtawHY')
  );
