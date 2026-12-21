import { describe, expect, it } from "@jest/globals";

import {
  istekGorunumu,
  type YerFotoIstegi,
} from "@/features/yonetim/yerFotoIstegi";

const simdi = Date.parse("2026-12-21T12:00:00Z");
const istek = (o: Partial<YerFotoIstegi>): YerFotoIstegi => ({
  id: "i",
  durum: "istendi",
  istendi_at: "2026-12-21T11:30:00Z",
  aday_sayisi: null,
  hata: null,
  ...o,
});

describe("#1574 B2d istekGorunumu", () => {
  it("istek yoksa ya da 24 saati geçtiyse yeniden istenir", () => {
    expect(istekGorunumu(null, simdi)).toEqual({ tur: "iste" });
    expect(
      istekGorunumu(
        istek({
          durum: "bitti",
          aday_sayisi: 0,
          istendi_at: "2026-12-20T11:59:00Z",
        }),
        simdi,
      ),
    ).toEqual({ tur: "iste" });
  });
  it("istendi ve çalışıyor: bekliyor", () => {
    expect(istekGorunumu(istek({}), simdi).tur).toBe("bekliyor");
    expect(istekGorunumu(istek({ durum: "calisiyor" }), simdi).tur).toBe(
      "bekliyor",
    );
  });
  it("hata kodu; kodsuz hata bilinmiyor", () => {
    expect(
      istekGorunumu(istek({ durum: "hata", hata: "kova" }), simdi),
    ).toEqual({ tur: "hata", kod: "kova" });
    expect(istekGorunumu(istek({ durum: "hata" }), simdi)).toEqual({
      tur: "hata",
      kod: "bilinmiyor",
    });
  });
  it("son 24 saatte bitti: adayı çıkmadıysa bulunamadı, çıktıysa arandı", () => {
    expect(
      istekGorunumu(istek({ durum: "bitti", aday_sayisi: 0 }), simdi).tur,
    ).toBe("bulunamadi");
    expect(
      istekGorunumu(istek({ durum: "bitti", aday_sayisi: 2 }), simdi).tur,
    ).toBe("arandi");
  });
});
