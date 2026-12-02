// #995 Test kullanıcısı: giriş ve temizlik (iş akışı `test-kullanicisi`). Uygulamaya giriş ekranı ya da şifre yolu EKLENMEZ.
//
//   node scripts/test-kullanicisi.mjs hazirla   → anahtar, kullanıcı, tek kullanımlık giriş bağlantısı, oturum, eski gezilerin silinmesi
//   node scripts/test-kullanicisi.mjs temizle   → koşu sonunda test hesabının gezilerini yine siler ve oturumu kapatır (logout, global)
//
// Akış (hazirla):
// 1. service_role anahtarı çalışma anında Yönetim API'sinden alınır ve hemen maskelenir (servis-anahtari.mjs).
// 2. Admin API: test kullanıcısı oluşturulur (e-postası onaylı) ya da zaten varsa olduğu gibi kalır.
// 3. Admin API: o kullanıcı için tek kullanımlık giriş bağlantısı (magic link) üretilir; e-posta GÖNDERİLMEZ.
// 4. Bağlantı açılır (yönlendirme izlenmeden): Supabase onu tüketir ve oturumu dönüş adresinin parçasına (#access_token=…)
//    yazar; oturum o adresten okunur. Uygulama PKCE kullandığı için bu parçayı kendisi kabul etmez (auth-js "Not a valid PKCE
//    flow url"); bu yüzden oturum Playwright'a dosyayla verilir, Playwright onu uygulama açılmadan tarayıcı deposuna yazar
//    (`sb-<ref>-auth-token`, supabase-js'in kendi biçimi). Supabase Auth'ta yönlendirme izni gerekmez: dönüş adresi izinli
//    değilse Site URL'e döner, oturum yine parçadadır.
// 5. Profilde `test_hesabi = true` (yalnız service_role yazabilir; #995 migration).
// 6. Test hesabının kendi oturumuyla `test_gezilerini_temizle()`: yalnız test hesabının sahibi olduğu geziler silinir.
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
  const { anahtar, ref } = await servisAnahtari();
  const anon = gerekli('SUPABASE_ANON_KEY');
  const eposta = gerekli('TK_EPOSTA').toLowerCase();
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

  // 5. Profil işareti (yalnız service_role). Profil hesap açılınca sunucuda kendiliğinden oluşur.
  const profil = await fetch(`${taban}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}`, {
    method: 'PATCH',
    headers: { ...servis, prefer: 'return=representation' },
    body: JSON.stringify({ test_hesabi: true }),
  });
  const satirlar = await json(profil);
  if (!profil.ok || !Array.isArray(satirlar) || satirlar.length !== 1 || satirlar[0]?.test_hesabi !== true) {
    console.error(`profil test hesabı olarak işaretlenemedi (HTTP ${profil.status}); #995 migration'ı uygulandı mı?`);
    process.exit(1);
  }
  console.log('profil: test_hesabi = true');

  // 6. Eski geziler (test hesabının kendi oturumuyla; fonksiyon test olmayan hesapta hiçbir şey yapmaz).
  const silinen = await temizlikCagir(taban, anon, oturum.access_token);

  await writeFile(dosya, JSON.stringify({ depoAnahtari: depoAnahtari(taban), oturum: { ...oturum, user } }), { mode: 0o600 });
  await chmod(dosya, 0o600);
  console.log(`hazır · silinen eski gezi: ${silinen}`);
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
