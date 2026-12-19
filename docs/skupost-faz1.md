# Skupost — Faz 1 Spesifikasyonu

**Ürün:** E-ticaret satıcısı bir ürün linki yapıştırır, bir haftalık hazır sosyal medya içeriği alır.
**Pazar:** ABD / İngilizce. Arayüz dili İngilizce.
**İş modeli:** Aylık abonelik (Polar). Ücretsiz deneme: 3 ürün.
**Kısıt:** Görsel ve video ÜRETİLMEZ. Sadece metin. Maliyet kullanıcıyla birlikte patlamamalı.

---

## 1. Faz 1 adımları

| Adım | İçerik |
|---|---|
| P0 | Kurulum: Next.js (App Router) + TypeScript + Tailwind, Supabase, Vercel, repo |
| P1 | Tasarım kilidi: token'lar, temel bileşenler, etiket-kart imza bileşeni |
| P2 | Ürün çekme: link → başlık/açıklama/fiyat/görsel/marka + elle giriş fallback |
| P3 | Üretim motoru: iki aşamalı prompt, JSON çıktı şeması, hata/retry |
| P4 | Sonuç ekranı: etiket kartları, kopyala, yeniden üret, kalıcı sonuç sayfası |
| P5 | Üyelik: Supabase auth (e-posta + Google), kullanım sayacı |
| P6 | Polar aboneliği: checkout, webhook, plan durumu, limit uygulaması |
| P7 | Landing + kayıtsız demo (hero'da canlı deneme, IP bazlı limit) |
| P8 | SEO/GEO temeli: schema işaretlemesi, `llms.txt`, blog altyapısı |
| P9 | Analytics + hata takibi |

Sıra bağlayıcı. P7 (kayıtsız demo) motorun üstüne kurulduğu için P3'ten önce yapılamaz.

**Faz 1'de OLMAYACAKLAR:** zamanlama/otomatik paylaşım, mağaza entegrasyonu (Shopify/Etsy), görsel üretimi, takım hesapları, mobil, çoklu dil.

---

## 2. Veri şeması (Supabase / Postgres)

Tüm tablolarda RLS açık. Politika temeli: `user_id = auth.uid()`.

### profiles
| kolon | tip | not |
|---|---|---|
| id | uuid PK | `auth.users.id` referansı |
| email | text | |
| plan | text | `free` \| `starter` \| `pro` |
| free_generations_used | int | varsayılan 0 |
| brand_tone | text | `direct` \| `playful` \| `premium` |
| created_at | timestamptz | |

### products
| kolon | tip | not |
|---|---|---|
| id | uuid PK | |
| user_id | uuid | FK profiles, nullable (anonim demo için) |
| source_url | text | |
| title | text | |
| description | text | |
| price | numeric | nullable |
| currency | text | nullable |
| image_url | text | sadece referans, üretimde kullanılmaz |
| brand | text | nullable |
| raw | jsonb | çekilen ham veri |
| created_at | timestamptz | |

### generations
| kolon | tip | not |
|---|---|---|
| id | uuid PK | |
| user_id | uuid | nullable (anonim demo) |
| product_id | uuid | FK products |
| status | text | `pending` \| `done` \| `failed` |
| model | text | |
| input_hash | text | ürün verisi + ton hash'i, cache anahtarı |
| output | jsonb | bkz. bölüm 4 |
| error | text | nullable |
| cost_cents | numeric | maliyet takibi |
| created_at | timestamptz | |

`input_hash` üzerinde unique index → aynı ürün + aynı ton tekrar üretilmez, cache'ten döner.

### subscriptions
| kolon | tip |
|---|---|
| id | uuid PK |
| user_id | uuid FK profiles |
| polar_customer_id | text |
| polar_subscription_id | text |
| status | text (`active` \| `canceled` \| `past_due`) |
| plan | text |
| current_period_end | timestamptz |

### anon_demos
| kolon | tip | not |
|---|---|---|
| id | uuid PK | |
| ip_hash | text | ham IP saklanmaz, hash'lenir |
| generation_id | uuid | FK generations |
| created_at | timestamptz | |

`ip_hash` başına 24 saatte 1 demo.

---

## 3. Ekran akışı

```
/                 landing — hero'da link input, kayıtsız 1 deneme
/generate         link gir veya elle gir → üretim → sonuç
/p/[id]           kalıcı sonuç sayfası (paylaşılabilir, kopyalanabilir)
/history          geçmiş üretimler
/pricing          planlar
/login            giriş / kayıt
/settings         marka tonu, hesap, abonelik yönetimi
```

**Kayıtsız demo akışı:** kullanıcı `/` üzerinde link yapıştırır → tam çıktı üretilir → çıktının ilk bölümü açık gösterilir, gerisi için kayıt istenir. Kayıt olduğunda aynı üretim hesabına taşınır (yeniden üretim yapılmaz).

---

## 4. Çıktı JSON şeması

Model **yalnızca** bu JSON'u döndürür, başka hiçbir metin yok.

```json
{
  "product_summary": {
    "one_liner": "string",
    "audience": "string",
    "key_benefits": ["string", "string", "string"]
  },
  "reels": [
    {
      "hook": "string",
      "script": "string",
      "on_screen_text": ["string"],
      "cta": "string"
    }
  ],
  "carousel": {
    "slides": [{ "headline": "string", "body": "string" }],
    "caption": "string"
  },
  "stories": [{ "idea": "string", "text": "string" }],
  "captions": [
    { "platform": "instagram", "text": "string", "hashtags": ["string"] },
    { "platform": "tiktok", "text": "string", "hashtags": ["string"] }
  ],
  "ad_copy": [{ "angle": "string", "primary_text": "string", "headline": "string" }]
}
```

Adet kuralları: `reels` 3, `carousel.slides` 5–7, `stories` 5, `captions` 2, `ad_copy` 2.

Doğrulama: çıktı Zod şemasıyla parse edilir. Parse başarısızsa 1 kez retry, yine başarısızsa `status = failed` ve kullanıcının hakkı düşülmez.

---

## 5. Prompt mimarisi

İki aşamalı. Tek çağrıda her şeyi istemek kaliteyi düşürüyor; iki çağrı hâlâ kuruş maliyetinde.

**Aşama A — Açı üretimi.** Girdi: ürün başlığı, açıklaması, fiyatı, markası. Çıktı: hedef kitle tanımı, 3 satış açısı, 3 itiraz. Kısa JSON.

**Aşama B — İçerik yazımı.** Girdi: Aşama A çıktısı + marka tonu + platform kuralları. Çıktı: bölüm 4'teki tam JSON.

**Katmanlar:**
1. *Sistem katmanı* — rol, platform kuralları (Reels/TikTok süre ve hook mantığı), JSON şeması, "yalnızca JSON döndür" kuralı.
2. *Marka katmanı* — `brand_tone` değerine göre üç hazır ton profili: `direct`, `playful`, `premium`.
3. *Ürün katmanı* — çekilen veriler.

**Maliyet kontrolü:**
- `input_hash` cache — aynı girdi tekrar üretilmez.
- Ücretsiz kullanıcı: toplam 3 üretim.
- Ücretli plan: aylık üretim limiti (starter/pro).
- `cost_cents` her üretimde kaydedilir; kullanıcı başına aylık maliyet izlenir.

---

## 6. Ürün çekme (P2)

Sıra: (1) Open Graph / JSON-LD `Product` şeması, (2) yaygın e-ticaret platformlarının bilinen DOM yapıları, (3) başarısızsa kullanıcıya elle giriş formu.

Kural: çekme başarısız olduğunda hata gösterip yolu kapatma — elle giriş formunu aç. Çekme, ürünün önkoşulu değil kolaylığı.

Görsel indirilmez, yalnızca URL saklanır.

---

## 7. Tasarım token'ları

```
--ink:    #0E1116   metin, koyu yüzeyler
--paper:  #F7F6F2   arka plan
--signal: #2F4BFF   TEK aksiyon rengi
--kraft:  #C8B79A   ikincil yüzeyler, az kullanım
```

**Kural:** `--signal` yalnızca tıklanabilir birincil eylemlerde. Bir ekranda birden fazla birincil eylem varsa tasarım yanlıştır.

**Tipografi:** başlık için karakterli grotesk, gövde için ayrı okuma yüzü, SKU/kod/çıktı metinleri için mono.

**İmza element:** üretilen içerik kartları termal etiket görünümünde — kesik üst kenar, mono başlıkta SKU/ürün adı.

**Animasyon:** yalnızca üretim sonucunun belirme anında. Başka yerde scroll/hover efekti yok.

**Kaçınılacak görünüşler:** krem arka plan + serif + terracotta aksan; siyah + asit yeşili; gazete düzeni (hairline çizgi, sıfır radius, sıkışık sütun).

**Metin kuralları:** buton adı ile sonuç bildirimi aynı kelimeyi kullanır. Sistem terimleri (prompt, token, webhook) arayüzde geçmez. Hata mesajı ne olduğunu ve nasıl düzeltileceğini söyler. Boş ekran ne yapılacağını söyler.

---

## 8. Güvenlik kuralları

- RLS her tabloda açık, politikasız tablo bırakılmaz.
- Model API anahtarı yalnızca sunucu tarafında; istemciye asla düşmez.
- Üretim uç noktası kimlik + limit kontrolünden geçer; limit kontrolü istemcide değil sunucuda.
- Anonim demo için IP hash'i + 24 saat limiti; ham IP saklanmaz.
- Kullanıcı girdisi (URL) sunucuda doğrulanır; iç ağ adreslerine istek atılmaz (SSRF).
- Silme işlemlerinde fail-closed: kontrol sorgusu belirsizse silme.
