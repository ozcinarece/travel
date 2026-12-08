#!/usr/bin/env bash
# Migration'ları boş bir Postgres'e uygular ve RLS testlerini çalıştırır.
# PGHOST/PGPORT/PGUSER/PGPASSWORD ile bir sunucu verilir (CI: postgres servisi).
set -euo pipefail

cd "$(dirname "$0")/.."
DB=gezi_test

# UTF8 (Supabase ile aynı); yerel küme SQL_ASCII olsa da Türkçe metin testleri doğru çalışsın.
psql -v ON_ERROR_STOP=1 -q -d postgres -c "drop database if exists $DB" -c "create database $DB template template0 encoding 'UTF8' lc_collate 'C' lc_ctype 'C'"
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f tests/stub_supabase.sql
for f in migrations/*.sql; do
  echo "migration: $f"
  psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"
done
# #837: ertelenen veri silen adımlar (supabase/ertelenen) canlıda bütün migration'lardan SONRA çalışır (supabase-ertelenen
# iş akışı). Burada da aynı sırayla: migration'ların onlarsız uygulandığı ve ertelenenlerin son şemayla çalıştığı sınanır;
# RLS testleri ertelenenler uygulanmış (mağaza sonrası) hâli sınar.
for f in ertelenen/*.sql; do
  echo "ertelenen: $f"
  psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"
done
# RLS testleri dosya çalıştırır (`\i migrations/<ad>.sql`, ör. #383 temizliği yeniden). Taşınan dosyalar için testler değişmesin
# diye testler geçici bir klasörden çalışır: oradaki `migrations/` önce supabase/migrations'a, sonra (aynı ad yoksa)
# supabase/ertelenen'e bağlantı verir. Diğer yollar (`tests/…`) mutlak verilir.
KOK="$(pwd)"
GOLGE="$(mktemp -d)"
trap 'rm -rf "$GOLGE"' EXIT
mkdir "$GOLGE/migrations"
# Aynı ad iki klasörde varsa (ör. 20261217100000) migrations/ sürümü kazanır; testte ertelenen parçayı `\i` ile
# çağırmak gerekirse dosyayı ertelenen/ yoluyla verin.
for f in migrations/*.sql ertelenen/*.sql; do
  [ -e "$GOLGE/migrations/$(basename "$f")" ] || ln -s "$KOK/$f" "$GOLGE/migrations/$(basename "$f")"
done
(cd "$GOLGE" && psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$KOK/tests/rls_test.sql")
# #1046: rls_test.sql'den ayrı testler; rls_test fikstürünü kullanır, kendi değişikliklerini geri alır.
for f in tests/walk_cache_yol_test.sql; do
  echo "test: $f"
  psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"
done
