// #995 Test kullanıcısı: giriş ve temizlik (iş akışı `test-kullanicisi`). Uygulamaya giriş ekranı ya da şifre yolu EKLENMEZ.
//
//   node scripts/test-kullanicisi.mjs hazirla   → anahtar, kullanıcı, tek kullanımlık giriş bağlantısı, oturum, eski gezilerin silinmesi
//   node scripts/test-kullanicisi.mjs temizle   → koşu sonunda test hesabının gezilerini yine siler ve oturumu kapatır (logout, global)
//
// Akış (hazirla):
// 0. Adres denetimi: TK_EPOSTA `test-kullanicisi@…` ya da `test-kullanicisi+…@…` değilse hiçbir şey yapılmadan durulur
//    (gerçek bir hesap için giriş bağlantısı üretilmez, hesap işaretlenmez, gezileri silinmez).
// 1. service_role anahtarı çalışma anında Yönetim API'sinden alınır ve hemen maskelenir (servis-anahtari.mjs).
// 2. Admin API: test kullanıcısı oluşturulur (e-postası onaylı) ya da zaten varsa olduğu gibi kalır.
// 3. Admin API: o kullanıcı için tek kullanımlık giriş bağlantısı (magic link) üretilir; e-posta GÖNDERİLMEZ.
// 4. Bağlantı açılır (yönlendirme izlenmeden): Supabase onu tüketir ve oturumu dönüş adresinin parçasına (#access_token=…)
//    yazar; oturum o adresten okunur. Uygulama PKCE kullandığı için bu parçayı kendisi kabul etmez (auth-js "Not a valid PKCE
//    flow url"); bu yüzden oturum Playwright'a dosyayla verilir, Playwright onu uygulama açılmadan tarayıcı deposuna yazar
//    (`sb-<ref>-auth-token`, supabase-js'in kendi biçimi). Supabase Auth'ta yönlendirme izni gerekmez: dönüş adresi izinli
//    değilse Site URL'e döner, oturum yine parçadadır.
// 5. Profil: yalnız bu koşuda yeni oluşturulan hesapta `profil_hazirla()` (kullanıcının token'ıyla; auth.users üzerinde
//    profil açan tetikleyici yok) ve ardından `test_hesabi = true` (yalnız service_role yazabilir; #995 migration). Zaten var
//    olan hesap ancak `test_hesabi` zaten true ise kullanılır; değilse oturum kapatılıp durulur (gerçek hesap işaretlenmez).
// 6. Test hesabının kendi oturumuyla `test_gezilerini_temizle()`: yalnız test hesabının sahibi olduğu geziler silinir.
// 7. #1159 KK3: senaryonun eşya listesine (profil) bıraktığı eşyalar (`TEST_ESYALARI`, ad birebir) yine test hesabının kendi
//    oturumuyla silinir (RLS `esyalar_sahip`: yalnız kendi satırları). Senaryo artık "Profilime de kaydet"i kaldırdığı için bir
//    kez siler (eski koşuların bıraktığı "Test şarj kablosu"); sonra silinecek bir şey kalmaz. Hata koşuyu durdurmaz.
//
// Güvenlik (KK5): anahtar, bağlantı ve token'lar alındıkları anda `::add-mask::` ile maskelenir ve hiçbir yere yazılmaz;
// oturum dosyası yalnız çalıştırıcının geçici klasöründe (RUNNER_TEMP), 0600, artifact'a girmez. Loga yalnız durum ve sayı yazılır.
//
// Ortam: SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF, SUPABASE_ANON_KEY (yayımlanabilir anahtar), TK_EPOSTA, TK_ADRES
// (uygulamanın adresi; dönüş), TK_OTURUM (oturum dosyası yolu).
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

import { servisAnahtari } from './servis-anahtari.mjs';

/** Değeri Actions loglarında maskeler (boş ya da kısa değer maskelenmez; Actions tek karakterleri de maskeler, log bozulur). */
export function maskele(deger) {
  if (typeof deger === 'string' && deger.length >= 8) console.log(`::add-mask::${deger}`);
}

/** Dönüş adresinin parçasından (#a=1&b=2) ya da sorgusundan oturum alanları. Eksikse null. */
export function oturumParcasi(adres) {
  let url;
  try {
    url = new URL(adres);
  } catch {
    return null;
  }
  const p = new URLSearchParams(url.hash.replace(/^#/, ''));
  const access_token = p.get('access_token');
  const refresh_token = p.get('refresh_token');
  const expires_in = Number(p.get('expires_in'));
  if (!access_token || !refresh_token || !Number.isFinite(expires_in) || expires_in <= 0) return null;
  const expires_at = Number(p.get('expires_at')) || Math.floor(Date.now() / 1000) + expires_in;
  return { access_token, refresh_token, expires_in, expires_at, token_type: p.get('token_type') ?? 'bearer' };
}

/** supabase-js'in tarayıcı deposundaki anahtarı (`sb-<proje>-auth-token`). */
export function depoAnahtari(supabaseUrl) {
  return `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
}

/** Yalnız test adresi: `test-kullanicisi@alan` ya da `test-kullanicisi+etiket@alan` (büyük/küçük harf fark etmez). */
export function testEpostasiMi(eposta) {
  return typeof eposta === 'string' && /^test-kullanicisi(\+[^@\s]+)?@[^@\s]+\.[^@\s]+$/i.test(eposta.trim());
}

/**
 * Profilin test hesabı olduğunu güvenceye alır; olmazsa Error fırlatır (ileti adres ya da token içermez).
 * - yeni = true (hesap bu koşuda oluşturuldu): kullanıcının token'ıyla `rpc/profil_hazirla` (profil yoksa açar, varsa
 *   zararsız), sonra service_role ile `test_hesabi = true`; tam 1 satır ve true beklenir.
 * - yeni = false (hesap zaten vardı): yalnız okunur; profil yoksa ya da `test_hesabi` true değilse durulur.
 */
export async function profilHazirla({ taban, anon, servis, token, userId, yeni }, f = fetch) {
  const filtre = `${taban}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`;
  if (!yeni) {
    const oku = await f(`${filtre}&select=test_hesabi`, { headers: servis });
    const s = await json(oku);
    if (!oku.ok || !Array.isArray(s)) throw new Error(`profil okunamadı (HTTP ${oku.status})`);
    if (s.length !== 1 || s[0]?.test_hesabi !== true) {
      throw new Error('var olan hesap test hesabı olarak işaretli değil; gerçek bir hesap olabilir, işaretlenmeden ve silinmeden durdu');
    }
    return 'var';
  }
  const hazir = await f(`${taban}/rest/v1/rpc/profil_hazirla`, {
    method: 'POST',
    headers: { apikey: anon, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: '{}',
  });
  if (!hazir.ok) throw new Error(`profil açılamadı (HTTP ${hazir.status})`);
  const profil = await f(filtre, {
    method: 'PATCH',
    headers: { ...servis, prefer: 'return=representation' },
    body: JSON.stringify({ test_hesabi: true }),
  });
  const satirlar = await json(profil);
  if (!profil.ok || !Array.isArray(satirlar) || satirlar.length !== 1 || satirlar[0]?.test_hesabi !== true) {
    throw new Error(`profil test hesabı olarak işaretlenemedi (HTTP ${profil.status}); #995 migration'ı uygulandı mı?`);
  }
  return 'isaretlendi';
}

function gerekli(ad) {
  const d = process.env[ad] ?? '';
  if (!d) {
    console.error(`${ad} gerekli`);
    process.exit(1);
  }
  return d;
}

async function json(cevap) {
  return cevap.json().catch(() => ({}));
}

async function hazirla() {
  // 0. Adres denetimi her şeyden önce (anahtar bile alınmadan). Adres loga yazılmaz.
  const eposta = gerekli('TK_EPOSTA').trim().toLowerCase();
  if (!testEpostasiMi(eposta)) {
    console.error('TK_EPOSTA test adresi değil: `test-kullanicisi@…` ya da `test-kullanicisi+…@…` olmalı (TEST_KULLANICISI_EPOSTA depo değişkeni). Hiçbir hesaba dokunulmadı.');
    process.exit(1);
  }
  const { anahtar, ref } = await servisAnahtari();
  const anon = gerekli('SUPABASE_ANON_KEY');
  const adres = gerekli('TK_ADRES');
  const dosya = gerekli('TK_OTURUM');
  const taban = `https://${ref}.supabase.co`;
  const servis = { apikey: anahtar, authorization: `Bearer ${anahtar}`, 'content-type': 'application/json' };

  // 2. Kullanıcı: varsa 422 (email_exists) döner; o durumda olduğu gibi kullanılır.
  const olustur = await fetch(`${taban}/auth/v1/admin/users`, {
    method: 'POST',
    headers: servis,
    body: JSON.stringify({ email: eposta, email_confirm: true, user_metadata: { full_name: 'Test Kullanıcısı' } }),
  });
  const yeni = olustur.ok;
  if (olustur.ok) console.log('test kullanıcısı oluşturuldu');
  else if (olustur.status === 422) console.log('test kullanıcısı zaten var');
  else {
    console.error(`test kullanıcısı oluşturulamadı (HTTP ${olustur.status})`);
    process.exit(1);
  }

  // 3. Tek kullanımlık giriş bağlantısı (e-posta gönderilmez).
  const link = await fetch(`${taban}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: servis,
    body: JSON.stringify({ type: 'magiclink', email: eposta, redirect_to: adres }),
  });
  const l = await json(link);
  const ozellik = l.properties ?? l;
  const actionLink = typeof ozellik.action_link === 'string' ? ozellik.action_link : '';
  const hashedToken = typeof ozellik.hashed_token === 'string' ? ozellik.hashed_token : '';
  maskele(actionLink);
  maskele(hashedToken);
  maskele(ozellik.email_otp);
  if (!link.ok || (!actionLink && !hashedToken)) {
    console.error(`giriş bağlantısı üretilemedi (HTTP ${link.status})`);
    process.exit(1);
  }

  // 4. Bağlantı açılır; oturum dönüş adresinin parçasından. Olmazsa aynı tek kullanımlık token doğrudan doğrulanır.
  let oturum = null;
  if (actionLink) {
    const ac = await fetch(actionLink, { redirect: 'manual', headers: { apikey: anon } });
    const yer = ac.headers.get('location') ?? '';
    oturum = oturumParcasi(yer);
    if (oturum) {
      maskele(oturum.access_token);
      maskele(oturum.refresh_token);
    }
    console.log(`giriş bağlantısı açıldı (HTTP ${ac.status}; oturum ${oturum ? 'alındı' : 'yok'})`);
  }
  if (!oturum && hashedToken) {
    const dogrula = await fetch(`${taban}/auth/v1/verify`, {
      method: 'POST',
      headers: { apikey: anon, 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'magiclink', token_hash: hashedToken }),
    });
    const d = await json(dogrula);
    maskele(d.access_token);
    maskele(d.refresh_token);
    if (dogrula.ok && d.access_token && d.refresh_token) {
      oturum = {
        access_token: d.access_token,
        refresh_token: d.refresh_token,
        expires_in: d.expires_in,
        expires_at: d.expires_at ?? Math.floor(Date.now() / 1000) + Number(d.expires_in ?? 3600),
        token_type: d.token_type ?? 'bearer',
      };
    }
    console.log(`token doğrulaması (HTTP ${dogrula.status}; oturum ${oturum ? 'alındı' : 'yok'})`);
  }
  if (!oturum) {
    console.error('oturum alınamadı');
    process.exit(1);
  }
  const kullaniciCevap = await fetch(`${taban}/auth/v1/user`, { headers: { apikey: anon, authorization: `Bearer ${oturum.access_token}` } });
  const user = await json(kullaniciCevap);
  if (!kullaniciCevap.ok || typeof user.id !== 'string' || String(user.email ?? '').toLowerCase() !== eposta) {
    console.error(`oturumun kullanıcısı doğrulanamadı (HTTP ${kullaniciCevap.status})`);
    process.exit(1);
  }

  // 5. Profil: yeni hesapta aç ve işaretle; var olan hesap yalnız zaten işaretliyse kullanılır.
  try {
    const durum = await profilHazirla({ taban, anon, servis, token: oturum.access_token, userId: user.id, yeni });
    console.log(durum === 'var' ? 'profil: test_hesabi zaten true' : 'profil açıldı: test_hesabi = true');
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'profil hazırlanamadı');
    // Yalnız bu koşuda açılan oturum kapatılır (scope=local: hesabın başka cihazlardaki oturumlarına dokunulmaz).
    await fetch(`${taban}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: { apikey: anon, authorization: `Bearer ${oturum.access_token}` },
    }).catch(() => {});
    process.exit(1);
  }

  // 6. Eski geziler (test hesabının kendi oturumuyla; fonksiyon test olmayan hesapta hiçbir şey yapmaz).
  const silinen = await temizlikCagir(taban, anon, oturum.access_token);
  // 7. Senaryonun eşya listesine bıraktığı test eşyaları (yalnız adları birebir tutanlar).
  const esya = await testEsyalariniSil({ taban, anon, token: oturum.access_token, userId: user.id }).catch(() => null);
  console.log(esya === null ? 'test eşyaları silinemedi (koşu sürer)' : `silinen test eşyası: ${esya}`);

  await writeFile(dosya, JSON.stringify({ depoAnahtari: depoAnahtari(taban), oturum: { ...oturum, user } }), { mode: 0o600 });
  await chmod(dosya, 0o600);
  console.log(`hazır · silinen eski gezi: ${silinen}`);
}

/** #1159 KK3: senaryonun eşya listesine eklediği eşyaların adları (senaryolar.spec.ts `esyaEkle`). */
export const TEST_ESYALARI = ['Test şarj kablosu'];

/**
 * #1159 KK3: test hesabının eşya listesinden yalnız `TEST_ESYALARI` adlı satırları siler (kullanıcının token'ıyla; RLS başka
 * hesaba dokundurmaz, süzgeçte de `user_id` açıkça test kullanıcısı). Silinen satır sayısı; olmazsa null (koşu sürer).
 */
export async function testEsyalariniSil({ taban, anon, token, userId }, f = fetch) {
  if (typeof userId !== 'string' || !userId) return null;
  const adlar = TEST_ESYALARI.map((a) => `"${a}"`).join(',');
  const cevap = await f(`${taban}/rest/v1/esyalar?user_id=eq.${encodeURIComponent(userId)}&ad=in.(${encodeURIComponent(adlar)})&select=id`, {
    method: 'DELETE',
    headers: { apikey: anon, authorization: `Bearer ${token}`, prefer: 'return=representation' },
  });
  if (!cevap.ok) return null;
  const satirlar = await json(cevap);
  return Array.isArray(satirlar) ? satirlar.length : null;
}

async function temizlikCagir(taban, anon, token) {
  const cevap = await fetch(`${taban}/rest/v1/rpc/test_gezilerini_temizle`, {
    method: 'POST',
    headers: { apikey: anon, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: '{}',
  });
  const sayi = await json(cevap);
  if (!cevap.ok || !Number.isInteger(sayi)) {
    console.error(`gezi temizliği yapılamadı (HTTP ${cevap.status})`);
    process.exit(1);
  }
  return sayi;
}

async function temizle() {
  const ref = gerekli('SUPABASE_PROJECT_REF');
  const anon = gerekli('SUPABASE_ANON_KEY');
  const dosya = gerekli('TK_OTURUM');
  const taban = `https://${ref}.supabase.co`;
  let kayit;
  try {
    kayit = JSON.parse(await readFile(dosya, 'utf8'));
  } catch {
    console.log('oturum dosyası yok; temizlik atlandı');
    return;
  }
  let token = kayit.oturum?.access_token ?? '';
  maskele(token);
  // Koşu bir saati geçmez; yine de süresi dolduysa yenilenir.
  if ((kayit.oturum?.expires_at ?? 0) - 60 < Date.now() / 1000) {
    const yenile = await fetch(`${taban}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: anon, 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: kayit.oturum?.refresh_token }),
    });
    const y = await json(yenile);
    maskele(y.access_token);
    maskele(y.refresh_token);
    token = y.access_token ?? '';
  }
  if (!token) {
    console.log('oturum yenilenemedi; temizlik sonraki koşunun başına kaldı');
    return;
  }
  console.log(`koşu sonu · silinen gezi: ${await temizlikCagir(taban, anon, token)}`);
  // Oturum kapatılır (scope=global): yenileme token'ı geçersiz olur; koşudan sonra hiçbir yerde kullanılamaz.
  const cikis = await fetch(`${taban}/auth/v1/logout?scope=global`, {
    method: 'POST',
    headers: { apikey: anon, authorization: `Bearer ${token}` },
  });
  console.log(`oturum kapatıldı (HTTP ${cikis.status})`);
  if (!cikis.ok) process.exitCode = 1;
}

// Yalnız doğrudan çalıştırılınca (testler saf yardımcıları içe aktarır).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const komut = process.argv[2];
  if (komut === 'hazirla') await hazirla();
  else if (komut === 'temizle') await temizle();
  else {
    console.error('kullanım: node scripts/test-kullanicisi.mjs hazirla|temizle');
    process.exit(1);
  }
}
