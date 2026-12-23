# LabRadar — Mimari Karar Kayıtları (ADR)

Bu belge, **LabRadar** klinik karar destek (CDS) prototipinin çekirdek mühendislik ve klinik güvenlik kararlarını gerekçeleriyle birlikte kayıt altına alır.

---

## ADR-001: Klinik Karar Motorunda LLM Yerine %100 Deterministik Kural Motoru Seçimi

- **Durum:** Kabul Edildi
- **İlgili Modüller:** `src/engine/rules/rules.ts`, `src/engine/analyze.ts`, `SPEC.md`

### Bağlam
Poliklinik laboratuvar sonuçları ve aktif ilaç listeleri üzerinden ilaç–böbrek kontrendikasyonlarını, kritik elektrolit sapmalarını ve boylamasına trend düşüşlerini değerlendirirken karar motorunun hangi yaklaşımla (Büyük Dil Modeli / LLM vs. deterministik kural motoru) inşa edileceği belirlenmeliydi.

### Karar
`src/engine/` altındaki karar motorunun tamamı **%100 deterministik TypeScript kuralları** ile yazıldı. Motor içinde **hiçbir LLM/AI API çağrısı**, dış ağ isteği, React/Next.js veya tarayıcı API bağımlılığı (`window`, `document`) bulunmaz.

### Gerekçe ve Ödünleşimler
- **Sıfır Halüsinasyon:** İlaç–lab çakışması (`eGFR < 30` ile Metformin) veya kritik elektrolit (`K+ >= 5.5 mmol/L`) gibi hasta güvenliği eşiklerinde olasılıksal çıkarım kabul edilemez.
- **Tam Tekrarlanabilirlik (Reproducibility):** Aynı `PatientInput` nesnesi her zaman bit-düzeyinde özdeş `AnalysisResult`, `ClinicalAlert[]` ve `AuditEntry[]` üretir.
- **Klinik ve Hukuki Sorumluluk Sınırı:** LabRadar tanı koymaz, tedavi veya reçete yazmaz; yalnızca kılavuz eşik sapmalarını (örn. KDIGO 2024) kanıt gözlem ID'leriyle raporlar. Deterministik kurallar her kararın nedenini eksiksiz açıklanabilir kılar.
- **Ödünleşim:** Serbest metin (unstructured) epikriz notlarını yorumlama kapsam dışı bırakılmış, yapılandırılmış laboratuvar/ilaç ve CSV akışına odaklanılmıştır.

---

## ADR-002: Özel JSON Yerine HL7 FHIR R4 + LOINC Standardı ve `?embed=sidepanel` (SMART on FHIR) Mimarisi

- **Durum:** Kabul Edildi
- **İlgili Modüller:** `src/engine/fhir/builder.ts`, `src/engine/fhir/normalize.ts`, `src/components/LabRadarWorkspace.tsx`, `src/components/ClinicianSidePanel.tsx`

### Bağlam
Sağlık bilişim sistemlerinde (HBYS / LIS) farklı kurum ve cihazlardan gelen laboratuvar verileri farklı parametre adları (`Kreatinin`, `Creatinine`, `Cr`) ve farklı birimler (`umol/L`, `mg/dL`, `mmol/L`) ile taşınmaktadır. Ayrıca klinik karar destek panelleri sahada bağımsız uygulamalar olarak değil, mevcut HBYS ekranlarının içine gömülü yan paneller olarak çalışır.

### Karar
1. Tüm geçerli ölçümler standart **LOINC** kodlarına (`system: "http://loinc.org"`) ve **UCUM** birimlerine eşlenerek **HL7 FHIR R4 `Bundle` (`type: "collection"`)** (`Patient`, `Observation`, `MedicationRequest`) olarak üretilir.
2. Arayüz, `?embed=sidepanel` sorgu parametresi ile üst menü ve sol HBYS simülasyonunu gizleyip yalnızca **Hekim Yan Paneli**ni tam genişlikte açan SMART on FHIR benzeri gömülü önizleme modu sunar.
3. Ek entegrasyon yüzeyi olarak `"HBYS Notu Kopyala"` (poliklinik notu düz metin aktarımı), `"FHIR JSON İndir (.json)"` ve `POST /api/analyze` REST uç noktası sağlanır.

### Gerekçe ve Ödünleşimler
- **Birlikte Çalışabilirlik (Interoperability):** Özel/kapalı bir JSON şeması yerine uluslararası HL7 FHIR R4 + LOINC standardının seçilmesi, çıktının doğrudan FHIR sunucularına veya kurumsal veri ambarlarına aktarılmasını sağlar.
- **Sıfır Sürtünmeli HBYS Entegrasyonu:** `?embed=sidepanel` modu, aracın bir HBYS içinde `<iframe>` / SMART on FHIR paneli olarak nasıl konumlanacağını harici kurulum gerektirmeden gösterir.
- **Ödünleşim:** FHIR R4 yapısı yalın JSON'a göre daha ayrıntılıdır; bu nedenle mühendis odaklı ham FHIR görünümü hekim ekranından ayrılmıştır (bkz. ADR-005).

---

## ADR-003: Fizyolojik Sınır Dışı Değerlerin Silinmeyip `QUARANTINED` Olarak İzole Edilmesi

- **Durum:** Kabul Edildi
- **İlgili Modüller:** `src/engine/fhir/normalize.ts`, `src/engine/fhir/builder.ts`, `src/engine/analyze.ts`, `src/components/ClinicianSidePanel.tsx`

### Bağlam
Poliklinik pratiğinde manuel veri girişi veya hatalı LIS aktarımı sonucu ondalık kayması (ör. `4.5 mmol/L` yerine `Potasyum = 45 mmol/L`), negatif değer (`ALT = -4 U/L`), geçersiz takvim tarihi (`2025-02-30`) veya desteklenmeyen birim içeren kayıtlar sık görülür. Bu kayıtların sessizce silinmesi veri izlenebilirliğini yok eder; doğrudan kural motoruna sokulması ise sahte kritik alarmlara (`R06_POTASSIUM_CRITICAL`) yol açar.

### Karar
Fizyolojik karantina sınırları dışında kalan veya yapısal/tarih/birim hatası taşıyan ölçümler **silinmez**. Bunun yerine:
1. Ölçüm `status: "QUARANTINED"` olarak işaretlenir ve gerekçesiyle `DataQualityReport.issues` listesine eklenir.
2. `QUARANTINED` kayıtlar **HL7 FHIR R4 Bundle'a ve klinik kural motoruna ASLA sokulmaz** (hem boru hattında hem de `builder.ts` ve `rules.ts` içinde savunma derinliği / defense-in-depth filtresi bulunur).
3. Arayüzde klinik uyarılardan ayrı bir **"Veri Hijyeni & Karantina Kalkanı"** kartında raporlanır.

### Gerekçe ve Ödünleşimler
- **Sahte Kritik Alarmın Önlenmesi:** `Potasyum = 45 mmol/L` gibi bir yazım hatası `R06_POTASSIUM_CRITICAL` üretmek yerine veri kalite hatası olarak işaretlenir.
- **Veri Kaybı Olmaması:** Hatalı kayıt tamamen yok edilmediği için hem hekim hem veri mühendisi kaynağını (ham değer, ham birim, kayıt ID'si) görebilir.
- **Ödünleşim:** Karantina sınırları fizyolojik uç değerler gözetilerek geniş tutulmuştur (örn. Potasyum `1.5–10.0 mmol/L`, eGFR `1–200 mL/min/1.73m2`); böylece gerçek ağır patolojiler reddedilmeden yalnızca imkânsız/hatalı kayıtlar izole edilir.

---

## ADR-004: R04 (180 Gün) ve R05 (365 Gün) Zaman Pencerelerinin `Date.now()` Yerine Son Geçerli Tahlil Tarihine Bağlanması

- **Durum:** Kabul Edildi
- **İlgili Modüller:** `src/engine/rules/rules.ts`, `src/engine/fhir/normalize.ts`

### Bağlam
Boylamasına trend kuralları olan `R04_HGB_SILENT_DROP` (180 gün içinde tepe değerden `>= 2.0 g/dL` düşüş) ve `R05_EGFR_RAPID_DECLINE` (365 gün içinde en eski ölçümden `>= %25` düşüş) için zaman penceresi referans noktası seçilmeliydi.

### Karar
Zaman pencereleri sistem saatine (`Date.now()`) değil, ilgili parametrenin **en güncel geçerli (`VALID`) ölçüm tarihine** göre geriye doğru hesaplanır (`latestObs.dateMs - windowDays * 86_400_000`). Tarih ayrıştırma işlemleri UTC tabanlı yapılarak yaz/kış saati (DST) kaymaları engellenir.

### Gerekçe ve Ödünleşimler
- **Zaman Bağımsız Determinizm:** Bir hasta vakası bugün de, 2 yıl sonra da analiz edilse aynı sonucu üretir; birim testleri, canlı benchmark senaryoları ve retrospektif klinik denetimler tarih geçişiyle bozulmaz.
- **Klinik Doğruluk:** Gecikmeli sisteme düşen veya eski bir poliklinik vizitine ait retrospektif veri incelenirken trend penceresi hastanın kendi son tahlil tarihine göre doğru değerlendirilir.
- **Ödünleşim:** Ölçümün bugüne göre ne kadar "bayat" (stale) olduğu ayrı bir bayatlık kuralı olarak ele alınmamış, mevcut kapsamda yalnızca tahliller arası boylamasına değişim hızı modellenmiştir.

---

## ADR-005: Alarm Yorgunluğu İçin `SUPPRESSED` Katmanı, 7 Kurallı Audit Trail ve "Hekim Görünümü / Mühendis X-Ray" Ayrımı

- **Durum:** Kabul Edildi
- **İlgili Modüller:** `src/engine/rules/rules.ts`, `src/engine/audit/audit.ts`, `src/components/LabRadarWorkspace.tsx`, `src/components/ClinicianSidePanel.tsx`, `src/components/EngineerXRay.tsx`

### Bağlam
Klinik karar destek sistemlerinin sahada reddedilmesinin en yaygın nedeni **alarm yorgunluğudur (alert fatigue)**. Diyabet ilacı kullanmayan bir hastada tek seferlik `108 mg/dL` glukoz veya izole `46 U/L` ALT için kırmızı/sarı uyarı üretmek hekimin dikkatini gerçek kritik risklerden uzaklaştırır. Aynı şekilde hekim ekranına ham FHIR JSON ve mühendislik benchmark tablolarının yığılması bilişsel yükü artırır.

### Karar
1. **`R07_NOISE_SUPPRESSION` (`SUPPRESSED`) Katmanı:** Düşük klinik riskli tek seferlik sınırda glukoz (`101–115 mg/dL`, diyabet ilacı yokken) ve izole hafif ALT (`41–55 U/L`) sapmaları için `CRITICAL`/`WARNING` üretilmez; bulgu şeffaf biçimde `SUPPRESSED` olarak işaretlenir ve hekim panelinde yalnızca açılır (collapsible) sakin bir satır olarak sunulur.
2. **Eksiksiz 7 Kurallı Audit Trail:** Her analizde yalnızca tetiklenen kurallar değil, `R01–R07` kurallarının tamamı (`TRIGGERED`, `NOT_TRIGGERED`, `SUPPRESSED`, `SKIPPED_INSUFFICIENT_DATA`) hesaplanan değer, eşik, kanıt gözlem ID'leri ve kılavuz referansı ile kayıt altına alınır.
3. **İki Modlu Arayüz & Kademeli Açılım:** Üst çubukta `"Hekim Görünümü"` (varsayılan; salt-okunur hasta özeti + sol kenar şeritli sakin uyarı kartları + açılır `"Kanıt ve Kılavuz Detayı"`) ve `"Mühendis X-Ray"` (FHIR R4 Bundle, Audit Trail, 24 senaryolu Canlı Doğrulama Matrisi, REST API) ayrımı yapılır.

### Gerekçe ve Ödünleşimler
- **Düşük Bilişsel Yük, Yüksek Şeffaflık:** Hekim yalnızca aksiyon gerektiren bulgulara odaklanırken, bir kuralın neden tetiklenmediği veya neden bastırıldığı mühendis ve denetçiler için %100 izlenebilir kalır.
- **Ödünleşim:** Teknik inceleme yapmak isteyen kullanıcıların üst çubuktan tek tıkla `"Mühendis X-Ray"` sekmesine geçmesi gerekir; bu bilinçli ayrım poliklinik ekranının sadeliğini korur.
