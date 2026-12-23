# LabRadar

> **Klinik Sınır Bildirimi:** LabRadar **tanı koymaz**, **tedavi önermez** ve **reçete yazmaz**. Yalnızca kılavuz eşik sapmalarını, ilaç–laboratuvar çakışmalarını, sessiz boylamasına trend düşüşlerini ve veri kalite hatalarını kanıtlı (audit trail) biçimde raporlar. Klinik karar her zaman hekime aittir.

**LabRadar**, kirli poliklinik laboratuvar ve ilaç verilerini **HL7 FHIR R4** + **LOINC** standardına dönüştüren, fizyolojik karantina uygulayan ve **%100 deterministik TypeScript kurallarıyla** boylamasına trend analizi yapan bir Klinik Karar Destek (CDS) prototipidir. Karar motoru (`src/engine/`) içinde **sıfır LLM/AI çağrısı** bulunur.

**Canlı Demo:** https://labradar-three.vercel.app  
**Gömülü HBYS Yan Panel Önizlemesi (SMART on FHIR modu):** https://labradar-three.vercel.app/?embed=sidepanel *(üst menüyü ve sol editörü gizleyerek yalnızca Hekim Yan Panelini tam genişlikte açar)*

![LabRadar — Hekim Görünümü (Vaka 1: İlaç–Böbrek Çakışması)](./docs/screenshots/clinician-view.png)

---

## Çözdüğü 4 Poliklinik Problemi

| # | Poliklinik Problemi | LabRadar Yaklaşımı | Demo Vakası |
| :--- | :--- | :--- | :--- |
| **1** | **İlaç–Böbrek Çakışması & Hızlı Progresyon** | Aktif Metformin ve NSAID kullanımını güncel `eGFR` eşikleri ve 365 günlük yüzde kayıp trendiyle çapraz kontrol eder (`KDIGO 2024`). | `case-1-renal-drug` (`R01 + R03 + R05`) |
| **2** | **Normal Aralıkta Gizlenen Sessiz Trend Düşüşü** | Tek nokta erkek referans aralığında (13.5–17.5 g/dL) "normal" görünen son `Hemoglobin 13.8 g/dL` değerinin arkasındaki 180 günlük `16.2 → 13.8` (`-2.4 g/dL`) düşüşünü yakalar. | `case-2-silent-trend` (`R04`) |
| **3** | **Kirli Veri, SI Birim Uyuşmazlığı & Ondalık Hatası** | `umol/L`, `mmol/L`, `mmol/mol`, `g/L`, `mEq/L` birimlerini standartlaştırır; `Potasyum = 45 mmol/L` gibi yazım hatalarını silmeden `QUARANTINED` olarak izole ederek sahte `R06` alarmını engeller. | `case-3-dirty-units` (`3 dönüşüm + 1 karantina + R02`) |
| **4** | **Alarm Yorgunluğu (Alert Fatigue)** | Diyabet ilacı yokken tek seferlik `101–115 mg/dL` glukoz veya izole `41–55 U/L` ALT sapması için gereksiz uyarı üretmez; `SUPPRESSED` olarak Audit Log'a yazar. | `case-4-alert-fatigue` (`0 alarm + R07 SUPPRESSED`) |

---

## Mimari Veri Akışı

```mermaid
flowchart LR
    A["Ham Veri / CSV<br/>(HBYS Editörü, CSV, REST)"] --> B["Zod Doğrulama,<br/>Birim Dönüşümü &<br/>Karantina Filtresi"]
    B -->|QUARANTINED| C["Veri Kalite Raporu<br/>(İzole · Silinmez)"]
    B -->|VALID| D["HL7 FHIR R4 Bundle<br/>(Patient, LOINC Observation,<br/>MedicationRequest)"]
    D --> E["%100 Deterministik<br/>Kural Motoru (R01–R07)"]
    E --> F["7 Kurallı Audit Trail &<br/>Hekim Yan Paneli / X-Ray"]
```

- **İki Modlu Arayüz:** Varsayılan **Hekim Görünümü** (salt-okunur hasta özeti, sol kenar şeritli sakin uyarı kartları, açılır kanıt detayları, boylamasına trend grafiği ve `"HBYS Notu Kopyala"`) ile tek tıkla geçilen **Mühendis X-Ray** (FHIR R4 JSON indir/kopyala, Audit Trail, 24 senaryolu Canlı Doğrulama Matrisi, REST API).
- **Tam İzolasyon:** `src/engine/` saf TypeScript'tir; React, Next.js, tarayıcı API'si veya dış LLM servisi içermez.

---

## Desteklenen 7 LOINC Parametresi, Birim Dönüşümleri ve Karantina Sınırları

| Parametre | LOINC | Standart Birim | Otomatik Birim Dönüşümleri (Büyük/Küçük Harf Duyarsız) | Karantina Sınırları |
| :--- | :--- | :--- | :--- | :--- |
| **eGFR (CKD-EPI)** | `62238-1` | `mL/min/1.73m2` | `mL/min/1.73m2`, `mL/min/1.73m²`, `mL/min` (`× 1`) | `< 1` veya `> 200` |
| **Kreatinin** | `2160-0` | `mg/dL` | `umol/L`, `µmol/L` → `değer / 88.4` | `< 0.1` veya `> 30.0` |
| **Glukoz** | `2345-7` | `mg/dL` | `mmol/L` → `değer * 18.02` | `< 15` veya `> 1500` |
| **HbA1c** | `4548-4` | `%` | `mmol/mol` → `(değer * 0.0915) + 2.15` | `< 3.0` veya `> 25.0` |
| **Hemoglobin** | `718-7` | `g/dL` | `g/L` → `değer / 10` | `< 2.0` veya `> 25.0` |
| **Potasyum (K+)** | `2823-3` | `mmol/L` | `mEq/L` → `değer * 1` | `< 1.5` veya `> 10.0` |
| **ALT** | `1742-6` | `U/L` | `U/L`, `IU/L` (`× 1`) | `< 0` veya `> 10000` |

---

## 7 Deterministik Klinik Kural (`R01–R07`)

| Kural ID | Şiddet | Koşul (Yalnızca `VALID` Ölçümler ve `active` İlaçlar) | Kılavuz Referansı |
| :--- | :--- | :--- | :--- |
| `R01_METFORMIN_EGFR_CONTRA` | `CRITICAL` | Aktif Metformin + en güncel `eGFR < 30` | KDIGO 2024 |
| `R02_METFORMIN_EGFR_REVIEW` | `WARNING` | Aktif Metformin + en güncel `30 <= eGFR <= 44` | KDIGO 2024 |
| `R03_NSAID_RENAL_RISK` | `CRITICAL` | Aktif NSAID (İbuprofen, Naproksen, Diklofenak vb.) + en güncel `eGFR < 45` | KDIGO 2024 |
| `R04_HGB_SILENT_DROP` | `WARNING` | Son Hgb tarihinden geriye **180 gün** içinde en az 2 ölçüm ve tepe–son düşüşü `>= 2.0 g/dL` | Klinik Trend / Anemi İzlem |
| `R05_EGFR_RAPID_DECLINE` | `CRITICAL` | Son eGFR tarihinden geriye **365 gün** içinde en az 2 ölçüm ve en eski–son düşüşü `>= %25` | KDIGO 2024 |
| `R06_POTASSIUM_CRITICAL` | `CRITICAL` | En güncel Potasyum `>= 5.5 mmol/L` veya `<= 3.0 mmol/L` | KDIGO 2024 / Kritik Elektrolit |
| `R07_NOISE_SUPPRESSION` | `SUPPRESSED` | Diyabet ilacı yokken tek seferlik `101–115 mg/dL` glukoz veya izole `41–55 U/L` ALT → `CRITICAL`/`WARNING` bastırılır | Alarm Yorgunluğu Protokolü |

---

## Doğrulama ve Mimari Belgeler

- **Otomatik Test Paketi:** **62 / 62** Vitest birim ve entegrasyon testi yeşil (`src/engine/__tests__/engine.test.ts`: 46 test, `src/engine/__tests__/phase2.test.ts`: 16 test).
- **Canlı Doğrulama Matrisi:** **24 / 24** benchmark senaryosu (`%100` başarı, **`0` yanlış alarm / false positive**, `%100` karantina yakalama oranı) — `GET /api/benchmark` üzerinden canlı çalışır.
- **Mimari Karar Kayıtları:** [docs/ADR.md](./docs/ADR.md)
- **Teknik Spesifikasyon:** [SPEC.md](./SPEC.md)

---

## REST API Kullanımı (`curl`)

### 1. Uç Nokta Dokümantasyonu ve LOINC Sözlüğü (`GET /api/analyze`)

```bash
curl -s http://localhost:3000/api/analyze
```

### 2. Hasta Analizi (`POST /api/analyze`)

```bash
curl -s -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "patient": { "id": "pat-demo", "name": "Sentetik Hasta", "gender": "male" },
    "medications": [
      { "id": "m1", "name": "Metformin 1000 mg", "status": "active" },
      { "id": "m2", "name": "İbuprofen 600 mg", "status": "active" }
    ],
    "observations": [
      { "id": "o1", "parameter": "eGFR", "value": 48, "unit": "mL/min/1.73m2", "date": "2025-01-10" },
      { "id": "o2", "parameter": "eGFR", "value": 27, "unit": "mL/min/1.73m2", "date": "2025-07-08" },
      { "id": "o3", "parameter": "Potasyum", "value": 45, "unit": "mmol/L", "date": "2025-07-08" }
    ]
  }'
```

### 3. Canlı Doğrulama Matrisi (`GET /api/benchmark`)

```bash
curl -s http://localhost:3000/api/benchmark
```

---

## Yerel Kurulum ve Komutlar

```bash
# 1. Bağımlılıkları kur
npm install

# 2. 62 deterministik Vitest testini çalıştır
npm test

# 3. Tip kontrolü ve üretim derlemesi
npx tsc --noEmit
npm run build

# 4. Geliştirme sunucusunu başlat (http://localhost:3000)
npm run dev
```

## Lisans

Bu proje [MIT Lisansı](./LICENSE) ile lisanslanmıştır — Copyright (c) 2026 Hüseyin Ekber Aslan.
