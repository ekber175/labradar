# LabRadar — Klinik Karar Destek (CDS) Teknik Spesifikasyonu (`SPEC.md`)

**LabRadar**, kirli poliklinik laboratuvar ve ilaç verilerini **HL7 FHIR R4** standardına dönüştüren, veri hijyeni/karantina filtresi uygulayan ve %100 deterministik klinik kurallar ile boylamasına (longitudinal) trend analizi gerçekleştiren bir Klinik Karar Destek (CDS) prototipidir.

---

## 1. Proje Sınırları ve Mimari İlkeler

1. **Klinik Kapsam Sınırı:**
   - LabRadar **tanı koymaz**, **tedavi önermez** ve **reçete yazmaz**.
   - Yalnızca kılavuz eşik sapmalarını, ilaç–laboratuvar çakışmalarını, sessiz boylamasına trend düşüşlerini ve veri kalite hatalarını kanıtlı (**audit trail**) biçimde raporlar.
   - Her uyarıda zorunlu sorumluluk reddi beyanı yer alır: `"Tanı veya reçete niteliği taşımaz; klinik karar hekime aittir."`

2. **%100 Deterministik Karar Motoru:**
   - `src/engine/` altında **HİÇBİR LLM/AI API çağrısı bulunmaz**.
   - Tüm veri normalizasyonu, karantina kararları, FHIR R4 dönüşümleri, klinik kurallar ve denetim kayıtları saf, deterministik TypeScript kurallarıyla yürütülür.

3. **Çalışma Ortamı İzolasyonu:**
   - `src/engine/` altındaki hiçbir dosya React (`react`, `react-dom`), Next.js (`next/*`) veya tarayıcı API'si (`window`, `document`) import edemez ya da kullanamaz.
   - Zaman penceresi hesaplamaları `Date.now()` yerine ilgili laboratuvar parametresinin **en güncel geçerli tahlil tarihine** göre yapılır; böylece aynı girdi her zaman özdeş çıktı üretir.

---

## 2. Veri Hijyeni, LOINC Kodları, Birim Dönüşümleri ve Karantina Sınırları

Tüm ham laboratuvar gözlemleri Zod şeması ile doğrulanır, büyük/küçük harf duyarsız olarak parametre ve birim eşleştirmesinden geçirilir, standart birime dönüştürülür ve fizyolojik geçerlilik sınırlarına tabi tutulur.

| Parametre | LOINC Kodu | Standart Birim | Desteklenen Birim Dönüşümleri (Büyük/Küçük Harf Duyarsız) | Karantina Sınırları (Standart Birimde) |
| :--- | :--- | :--- | :--- | :--- |
| **eGFR (CKD-EPI)** | `62238-1` | `mL/min/1.73m2` | `mL/min/1.73m2`, `mL/min/1.73m²`, `mL/min` (× 1) | `< 1` veya `> 200` |
| **Kreatinin** | `2160-0` | `mg/dL` | `umol/L`, `µmol/L`, `μmol/L` → `değer / 88.4` | `< 0.1` veya `> 30.0` |
| **Glukoz** | `2345-7` | `mg/dL` | `mmol/L` → `değer * 18.02` | `< 15` veya `> 1500` |
| **HbA1c** | `4548-4` | `%` | `mmol/mol` → `(değer * 0.0915) + 2.15` | `< 3.0` veya `> 25.0` |
| **Hemoglobin** | `718-7` | `g/dL` | `g/L` → `değer / 10` | `< 2.0` veya `> 25.0` |
| **Potasyum (K+)** | `2823-3` | `mmol/L` | `mEq/L` → `değer * 1` | `< 1.5` veya `> 10.0` |
| **ALT** | `1742-6` | `U/L` | `U/L`, `IU/L` (× 1) | `< 0` veya `> 10000` |

### Karantina Politikası
- Karantina sınırları dışında kalan (veya geçersiz tarih / tanınmayan birim / sayısal olmayan değer taşıyan) ölçümler **silinmez**.
- İlgili ölçüm `status: "QUARANTINED"` olarak işaretlenir ve gerekçesiyle birlikte **Veri Kalite Raporu (`DataQualityReport`)** içine eklenir.
- `QUARANTINED` işaretli ölçümler **HL7 FHIR R4 Bundle'a ve klinik kural motoruna ASLA sokulmaz**.
- Böylece örneğin ondalık hatası içeren `Potasyum = 45 mmol/L` gibi bir kayıt karantinaya alınır ve yanlışlıkla `R06_POTASSIUM_CRITICAL` uyarısını tetiklemez.

### HL7 FHIR R4 Çıktı Standardı
- `Bundle` kaynağı `resourceType: "Bundle"`, `type: "collection"` olarak üretilir.
- İçerdiği kaynaklar:
  - `Patient`
  - Yalnızca geçerli (`VALID`) laboratuvar gözlemlerinden oluşan, `system: "http://loinc.org"` kodlu `Observation` kaynakları
  - İlaç listesini temsil eden `MedicationRequest` kaynakları

---

## 3. 7 Deterministik Klinik Kural (R01 – R07)

Kurallar yalnızca geçerli (`VALID`) gözlemler ve aktif (`active`) ilaçlar üzerinden çalışır.

| Kural ID | Şiddet (`severity`) | Tetiklenme Koşulu | Kılavuz Referansı |
| :--- | :--- | :--- | :--- |
| **`R01_METFORMIN_EGFR_CONTRA`** | `CRITICAL` | Aktif ilaçlarda Metformin var **ve** en güncel geçerli `eGFR < 30` mL/min/1.73m2. | KDIGO 2024 |
| **`R02_METFORMIN_EGFR_REVIEW`** | `WARNING` | Aktif ilaçlarda Metformin var **ve** en güncel geçerli `30 <= eGFR <= 44` mL/min/1.73m2. | KDIGO 2024 |
| **`R03_NSAID_RENAL_RISK`** | `CRITICAL` | Aktif ilaçlarda NSAID (İbuprofen, Naproksen, Diklofenak, Meloksikam, Ketoprofen, İndometazin, Selekoksib, Etorikoksib, Flurbiprofen, Deksketoprofen, Piroksikam vb.) var **ve** en güncel geçerli `eGFR < 45` mL/min/1.73m2. | KDIGO 2024 |
| **`R04_HGB_SILENT_DROP`** | `WARNING` | En güncel geçerli Hemoglobin tarihinden geriye **180 gün** (dahil) içinde en az 2 geçerli ölçüm varsa **ve** bu penceredeki en yüksek değer ile en güncel değer arasındaki düşüş `>= 2.0 g/dL` ise tetiklenir (son değer normal referans aralığında olsa bile). | Klinik Trend / Anemi İzlem Kılavuzu |
| **`R05_EGFR_RAPID_DECLINE`** | `CRITICAL` | En güncel geçerli eGFR tarihinden geriye **365 gün** (dahil) içinde en az 2 geçerli ölçüm varsa **ve** penceredeki en eski ölçümden en güncel ölçüme düşüş `>= %25` ise tetiklenir. | KDIGO 2024 |
| **`R06_POTASSIUM_CRITICAL`** | `CRITICAL` | En güncel geçerli Potasyum `>= 5.5 mmol/L` **veya** `<= 3.0 mmol/L`. | KDIGO 2024 / Kritik Elektrolit Eşiği |
| **`R07_NOISE_SUPPRESSION`** | `SUPPRESSED` | Diyabet ilacı (Metformin, İnsülin, Sülfonilüre, SGLT2i, DPP-4i, GLP-1 RA, Tiazolidindion vb.) kullanmayan hastada tek seferlik `101–115 mg/dL` glukoz **veya** `41–55 U/L` izole ALT yüksekliği varsa `CRITICAL`/`WARNING` üretilmez; alarm yorgunluğunu önlemek için bastırılır ve Audit Log'a `SUPPRESSED` olarak yazılır. | Alarm Yorgunluğu Önleme Protokolü |

---

## 4. Çıktı Sözleşmesi ve Faz Planı

### Zorunlu Alert Şeması (`ClinicalAlert`)
Her `ClinicalAlert` nesnesi eksiksiz olarak aşağıdaki alanları taşır:
- `ruleId`: Kural kimliği (`R01_METFORMIN_EGFR_CONTRA` … `R07_NOISE_SUPPRESSION`)
- `severity`: `"CRITICAL" | "WARNING" | "SUPPRESSED"`
- `title`: Kısa, anlaşılır klinik uyarı başlığı
- `summary`: Kanıta dayalı, tanı/reçete içermeyen özet açıklama
- `guidelineRef`: İlgili klinik kılavuz referansı
- `evidenceObservationIds`: Karara dayanak oluşturan geçerli gözlem ID listesi
- `computedMetric`: Hesaplanan metrik (ör. son değer, düşüş miktarı veya yüzde değişim)
- `disclaimer`: `"Tanı veya reçete niteliği taşımaz; klinik karar hekime aittir."`

### Zorunlu Denetim Kaydı (`AuditEntry`)
Her `analyzePatient(input)` çalıştırmasında 7 kuralın tamamı (`R01`–`R07`) için eksiksiz bir `AuditEntry` üretilir:
- `status`: `"TRIGGERED" | "NOT_TRIGGERED" | "SUPPRESSED" | "SKIPPED_INSUFFICIENT_DATA"`
- Kanıt gözlem ID'leri (`evidenceObservationIds`), hesaplanan metrik (`computedMetric`), eşik bilgisi (`threshold`), kılavuz referansı (`guidelineRef`) ve açıklayıcı değerlendirme nedeni (`reason`) içerir.

### Faz Planı
- **Faz 1 (Mevcut):** Yalnızca `src/engine/` çekirdek motoru (tip tanımları, Zod normalizasyon + karantina, HL7 FHIR R4 Bundle üretici, R01–R07 deterministik kurallar, tam Audit Log) + **35+ Vitest testi**.
- **Faz 2:** `POST /api/analyze` API rotası + 4 poliklinik demo vakası.
- **Faz 3:** Hekim Yan Paneli + Mühendis X-Ray Konsolu arayüzü.
