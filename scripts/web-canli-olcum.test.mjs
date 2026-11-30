// #542 KK2, #537 KK3: canlı ölçümün değerlendirme kuralları (ağsız).
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  UYDURMA_TOKEN,
  assetlinksDegerlendir,
  fontMu,
  fontlariDegerlendir,
  rapor,
  uzantiSayilari,
} from "./web-canli-olcum.mjs";

const BEKLENEN = { paket: "app.gezi.dev", sha256: "E9:96:C3:DD" };
const kayit = (paket, izler) =>
  JSON.stringify([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: paket,
        sha256_cert_fingerprints: izler,
      },
    },
  ]);

test("uydurma token davet biçiminde (24 karakter, paylasim_onizleme ile aynı kural)", () => {
  assert.match(UYDURMA_TOKEN, /^[A-Za-z0-9_-]{24}$/);
});

test("fontMu: uzantıya göre, sorgu dizesi olsa da", () => {
  assert.equal(
    fontMu(
      "https://x.dev/assets/nm/@expo-google-fonts/figtree/Figtree_400Regular.ttf",
    ),
    true,
  );
  assert.equal(fontMu("https://x.dev/assets/fonts/figtree/a.woff2?v=1"), true);
  assert.equal(fontMu("https://x.dev/_expo/static/js/web/entry-1.js"), false);
  assert.equal(fontMu("bozuk"), false);
});

test("fontlar: hepsi 200 ve font türü ise geçer", () => {
  const s = fontlariDegerlendir([
    { yol: "/a.ttf", durum: 200, tur: "font/ttf" },
    { yol: "/b.woff2", durum: 200, tur: "font/woff2; charset=binary" },
    { yol: "/c.ttf", durum: 200, tur: "application/octet-stream" },
  ]);
  assert.equal(s.gecti, true);
  assert.equal(s.satirlar[1].tur, "font/woff2");
});

test("fontlar: HTML dönen (#542 belirtisi) ya da 404 olan geçmez", () => {
  const s = fontlariDegerlendir([
    { yol: "/a.ttf", durum: 200, tur: "text/html; charset=utf-8" },
    { yol: "/b.ttf", durum: 404, tur: "font/ttf" },
    { yol: "/c.ttf", durum: 200, tur: "font/ttf" },
  ]);
  assert.equal(s.gecti, false);
  assert.equal(s.neden, "2 font adresi geçmedi");
});

test("fontlar: hiç istek yoksa ölçüm geçersiz", () => {
  assert.equal(fontlariDegerlendir([]).gecti, false);
});

test("assetlinks: doğru paket ve parmak izi geçer (büyük/küçük harf ve ayraç farkı önemsiz)", () => {
  const s = assetlinksDegerlendir(
    {
      durum: 200,
      tur: "application/json",
      govde: kayit("app.gezi.dev", ["e996c3dd"]),
    },
    BEKLENEN,
  );
  assert.deepEqual(s, { gecti: true, neden: "" });
});

test("assetlinks: SPA yedeği (HTML), 404, yanlış paket ya da parmak izi geçmez", () => {
  assert.equal(
    assetlinksDegerlendir(
      { durum: 200, tur: "text/html", govde: "<!DOCTYPE html>" },
      BEKLENEN,
    ).gecti,
    false,
  );
  assert.equal(
    assetlinksDegerlendir(
      { durum: 404, tur: "application/json", govde: "" },
      BEKLENEN,
    ).gecti,
    false,
  );
  assert.equal(
    assetlinksDegerlendir(
      {
        durum: 200,
        tur: "application/json",
        govde: kayit("baska.paket", ["E9:96:C3:DD"]),
      },
      BEKLENEN,
    ).gecti,
    false,
  );
  assert.equal(
    assetlinksDegerlendir(
      {
        durum: 200,
        tur: "application/json",
        govde: kayit("app.gezi.dev", ["AA:BB"]),
      },
      BEKLENEN,
    ).gecti,
    false,
  );
  assert.equal(
    assetlinksDegerlendir(
      { durum: 200, tur: "application/json", govde: "{" },
      BEKLENEN,
    ).gecti,
    false,
  );
});

test("rapor: tablo yol, durum ve tür içerir", () => {
  const md = rapor(
    "https://x.dev",
    fontlariDegerlendir([{ yol: "/a.ttf", durum: 200, tur: "font/ttf" }]),
    { gecti: true, neden: "" },
  );
  assert.match(md, /\| `\/a\.ttf` \| 200 ✅ \| font\/ttf \|/);
  assert.match(md, /\*\*assetlinks\.json:\*\* ✅/);
});

test("uzantı sayımı: ttf hiç yoksa da yazılır (#542 KK2 web'de woff2 ile ölçülür)", () => {
  const s = fontlariDegerlendir([
    { yol: "/f/a.woff2", durum: 200, tur: "font/woff2" },
    { yol: "/f/b.woff2", durum: 200, tur: "text/html" },
  ]);
  assert.equal(uzantiSayilari(s.satirlar), "ttf 0 · woff2 1/2");
});

test("fontlar: önce 200 dönen adrese gelen 304 geçer, adres bir kez yazılır (#542, 30 Kasım web-yayin)", () => {
  const s = fontlariDegerlendir([
    { yol: "/Figtree_400Regular.ttf", durum: 200, tur: "font/ttf" },
    { yol: "/Figtree_700Bold.ttf", durum: 200, tur: "font/ttf" },
    { yol: "/Figtree_700Bold.ttf", durum: 304, tur: undefined },
    { yol: "/Figtree_400Regular.ttf", durum: 304, tur: "" },
  ]);
  assert.equal(s.gecti, true);
  assert.equal(s.satirlar.length, 2);
  assert.deepEqual(
    s.satirlar.map((x) => [x.yol, x.durum]),
    [
      ["/Figtree_400Regular.ttf", 200],
      ["/Figtree_700Bold.ttf", 200],
    ],
  );
});

test("fontlar: önünde 200 olmayan 304 geçmez", () => {
  const s = fontlariDegerlendir([{ yol: "/a.ttf", durum: 304, tur: "" }]);
  assert.equal(s.gecti, false);
  assert.equal(s.neden, "1 font adresi geçmedi");
});

test("fontlar: tekrar istekte HTML ya da 404 dönerse adres düşer; ilk hata korunur", () => {
  const s = fontlariDegerlendir([
    { yol: "/a.ttf", durum: 200, tur: "font/ttf" },
    { yol: "/a.ttf", durum: 200, tur: "text/html" },
    { yol: "/b.ttf", durum: 404, tur: "text/html" },
    { yol: "/b.ttf", durum: 200, tur: "font/ttf" },
  ]);
  assert.equal(s.gecti, false);
  assert.equal(s.neden, "2 font adresi geçmedi");
  assert.equal(s.satirlar.find((x) => x.yol === "/a.ttf").tur, "text/html");
  assert.equal(s.satirlar.find((x) => x.yol === "/b.ttf").durum, 404);
});

test("rapor: tekrar istenen fontlar tabloda ve sayımda bir kez görünür; yetim 304 nedenini yazar", () => {
  const font = fontlariDegerlendir([
    { yol: "/a.ttf", durum: 200, tur: "font/ttf" },
    { yol: "/b.ttf", durum: 200, tur: "font/ttf" },
    { yol: "/a.ttf", durum: 304, tur: "" },
    { yol: "/b.ttf", durum: 304, tur: "" },
  ]);
  assert.equal(uzantiSayilari(font.satirlar), "ttf 2/2");
  const md = rapor("https://x.dev", font, { gecti: true, neden: "" });
  assert.equal(md.split("\n").filter((l) => l.startsWith("| `")).length, 2);
  assert.doesNotMatch(md, /304/);

  const yetim = fontlariDegerlendir([{ yol: "/c.ttf", durum: 304, tur: "" }]);
  assert.match(
    rapor("https://x.dev", yetim, { gecti: true, neden: "" }),
    /\| `\/c\.ttf` \| 304 ❌ \| önünde 200 yok \|/,
  );
});
