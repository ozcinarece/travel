// #199: PostgREST gömmeleri — uygulama (önerilen gezi) ve BO (gezi editörü) aynı biçimi kullanır.

/**
 * Günlerin durakları AÇIK ilişkiyle (gezi_duraklari.gezi_gun_id) gömülür. İki tabloya da anahtarlı bir tablo (#192'nin
 * gezi_rota_onbellek'i gibi) PostgREST'te çoktan-çoğa yol açarsa ipuçsuz gömme belirsiz kalır (PGRST201) ve gezi hiç açılmaz.
 */
/**
 * #725 KK3 (#709 KK2'nin istemci yarısı): durak sütunları açık listeyle. #311 (A1)'de `*` vardı, çünkü `gelis` sütunu migration'la
 * geliyordu ve adıyla istenseydi migration'sız giden JS PostgREST'ten 42703 alırdı. #644'ten sonra `gelis` canlıda. Liste
 * tablonun bugünkü bütün sütunları: BO gezi editörü de bu gömmeyi okur, onun için de bir şey eksilmez. Yeni sütun buraya
 * adıyla, yalnız migration canlıya çıktıktan sonra eklenir.
 */
export const GEZI_DURAK_SUTUNLARI = 'id, gezi_gun_id, sira, place_id, ad, kategori, sure_dk, lat, lng, konum_kaynagi, osm_id, google_fetched_at, gelis';

export const GEZI_GUNLERI_GOMME = `gezi_gunleri(id, gezi_id, sira, baslik, gezi_duraklari!gezi_duraklari_gezi_gun_id_fkey(${GEZI_DURAK_SUTUNLARI}))`;
