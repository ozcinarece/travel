// #692 inceleme: yüz rengi kişiye sabit. Gezilerim, rota kartı ve çanta (#806 KK+P2-5) aynı karmayı kullanır; bağımlılıksız.

/**
 * Kimliğin (`user_id`) FNV-1a karması paletin bir rengini seçer; kişi hangi kartta, hangi sırada olursa olsun aynı rengi alır
 * (kanvasta her kişinin rengi her kartta aynı).
 */
export function kisiRengi<T>(id: string, palet: readonly T[]): T {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return palet[(h >>> 0) % palet.length];
}
