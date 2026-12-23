import type { PatientInput } from '@/engine';

export interface DemoCase {
  id: string;
  title: string;
  shortBadge: string;
  clinicalStory: string;
  engineeringHighlight: string;
  expectedOutcomeSummary: string;
  input: PatientInput;
}

export const DEMO_CASES: DemoCase[] = [
  {
    id: 'case-1-renal-drug',
    title: 'İlaç–Böbrek Çakışması ve Hızlı eGFR Kaybı',
    shortBadge: '3 KRİTİK · KDIGO',
    clinicalStory:
      '68 yaşında, Tip 2 diyabet ve diz osteoartriti nedeniyle aktif Metformin ve İbuprofen kullanan hasta. 6 ay önce 48 olan eGFR değeri son kontrolde 27 mL/min/1.73m2 düzeyine (%43.75 kayıp) gerilemiştir.',
    engineeringHighlight:
      'Çoklu deterministik kural çakışması: aynı eGFR serisi üzerinden hem ilaç-lab kontrendikasyonu (R01, R03) hem de 365 günlük boylamasına yüzde düşüş (R05) tek geçişte kanıt ID’leriyle raporlanır.',
    expectedOutcomeSummary:
      'R01 (CRITICAL), R03 (CRITICAL) ve R05 (CRITICAL) tetiklenir; 0 karantina, 7 kurallı tam denetim kaydı.',
    input: {
      patient: {
        id: 'demo-pat-01',
        name: 'Kemal Arslan (Sentetik)',
        birthDate: '1957-03-18',
        gender: 'male',
      },
      medications: [
        {
          id: 'med-101',
          name: 'Metformin 1000 mg',
          status: 'active',
          dose: '1000 mg',
          frequency: '2x1',
          startDate: '2022-05-10',
        },
        {
          id: 'med-102',
          name: 'İbuprofen 600 mg',
          status: 'active',
          dose: '600 mg',
          frequency: '2x1',
          startDate: '2025-05-15',
        },
        {
          id: 'med-103',
          name: 'Amlodipin 5 mg',
          status: 'active',
          dose: '5 mg',
          frequency: '1x1',
          startDate: '2021-11-01',
        },
      ],
      observations: [
        {
          id: 'obs-101',
          parameter: 'eGFR',
          value: 48,
          unit: 'mL/min/1.73m2',
          date: '2025-01-10',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-102',
          parameter: 'eGFR',
          value: 27,
          unit: 'mL/min/1.73m2',
          date: '2025-07-08',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-103',
          parameter: 'Kreatinin',
          value: 2.35,
          unit: 'mg/dL',
          date: '2025-07-08',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-104',
          parameter: 'Potasyum',
          value: 4.8,
          unit: 'mmol/L',
          date: '2025-07-08',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-105',
          parameter: 'Hemoglobin',
          value: 12.9,
          unit: 'g/dL',
          date: '2025-07-08',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-106',
          parameter: 'HbA1c',
          value: 7.4,
          unit: '%',
          date: '2025-07-08',
          source: 'Merkez Poliklinik LIS',
        },
      ],
    },
  },
  {
    id: 'case-2-silent-trend',
    title: 'Normal Aralıkta Gizlenen Sessiz Hemoglobin Düşüşü',
    shortBadge: '1 UYARI · TREND',
    clinicalStory:
      '54 yaşında poliklinik kontrolüne gelen erkek hastanın güncel Hemoglobin değeri 13.8 g/dL ile erkek laboratuvar referans aralığı (13.5–17.5 g/dL) içinde görünmektedir. Ancak son 180 gün içinde 16.2 → 14.9 → 13.8 g/dL (toplam 2.4 g/dL) sessiz düşüş mevcuttur.',
    engineeringHighlight:
      'Tek nokta referans eşiği yerine en güncel ölçüm tarihinden geriye 180 günlük kayan pencere (Date.now() olmadan) üzerinde tepe-son fark analizi yapılır.',
    expectedOutcomeSummary:
      'Yalnızca R04 (WARNING) tetiklenir; 0 CRITICAL uyarı, 0 karantina.',
    input: {
      patient: {
        id: 'demo-pat-02',
        name: 'Selim Karahan (Sentetik)',
        birthDate: '1971-09-24',
        gender: 'male',
      },
      medications: [
        {
          id: 'med-201',
          name: 'Atorvastatin 20 mg',
          status: 'active',
          dose: '20 mg',
          frequency: '1x1',
          startDate: '2023-02-01',
        },
      ],
      observations: [
        {
          id: 'obs-201',
          parameter: 'Hemoglobin',
          value: 16.2,
          unit: 'g/dL',
          date: '2025-02-01',
          source: 'Dış Merkez Lab',
        },
        {
          id: 'obs-202',
          parameter: 'Hemoglobin',
          value: 14.9,
          unit: 'g/dL',
          date: '2025-04-20',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-203',
          parameter: 'Hemoglobin',
          value: 13.8,
          unit: 'g/dL',
          date: '2025-07-10',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-204',
          parameter: 'eGFR',
          value: 86,
          unit: 'mL/min/1.73m2',
          date: '2025-02-01',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-205',
          parameter: 'eGFR',
          value: 84,
          unit: 'mL/min/1.73m2',
          date: '2025-07-10',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-206',
          parameter: 'Potasyum',
          value: 4.1,
          unit: 'mmol/L',
          date: '2025-07-10',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-207',
          parameter: 'Glukoz',
          value: 94,
          unit: 'mg/dL',
          date: '2025-07-10',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-208',
          parameter: 'ALT',
          value: 22,
          unit: 'U/L',
          date: '2025-07-10',
          source: 'Merkez Poliklinik LIS',
        },
      ],
    },
  },
  {
    id: 'case-3-dirty-units',
    title: 'Kirli Birimler, Ondalık Hatası Karantinası ve Metformin Gözden Geçirme',
    shortBadge: 'KARANTİNA + R02',
    clinicalStory:
      '61 yaşında dış merkezden gelen SI birimli tahlillerde Glukoz 12.5 mmol/L, Kreatinin 150 umol/L, HbA1c 64 mmol/mol ve ondalık giriş hatalı Potasyum 45 mmol/L yer almaktadır. Hasta aktif Metformin kullanmakta olup eGFR değeri 38 mL/min/1.73m2’dir.',
    engineeringHighlight:
      '3 farklı SI birimi deterministik formüllerle standart birime çevrilir; fizyolojik sınır dışı Potasyum=45 karantinaya alınarak FHIR Bundle ve R06 motorundan izole edilir.',
    expectedOutcomeSummary:
      '3 birim dönüşümü, 1 karantina (Potasyum=45; R06 tetiklenmez), yalnızca R02 (WARNING) tetiklenir.',
    input: {
      patient: {
        id: 'demo-pat-03',
        name: 'Murat Demirtaş (Sentetik)',
        birthDate: '1964-11-05',
        gender: 'male',
      },
      medications: [
        {
          id: 'med-301',
          name: 'Metformin 850 mg',
          status: 'active',
          dose: '850 mg',
          frequency: '2x1',
          startDate: '2023-08-12',
        },
      ],
      observations: [
        {
          id: 'obs-301',
          parameter: 'Glukoz',
          value: 12.5,
          unit: 'mmol/L',
          date: '2025-07-05',
          source: 'Dış Merkez SI Export',
        },
        {
          id: 'obs-302',
          parameter: 'Kreatinin',
          value: 150,
          unit: 'umol/L',
          date: '2025-07-05',
          source: 'Dış Merkez SI Export',
        },
        {
          id: 'obs-303',
          parameter: 'HbA1c',
          value: 64,
          unit: 'mmol/mol',
          date: '2025-07-05',
          source: 'Dış Merkez SI Export',
        },
        {
          id: 'obs-304',
          parameter: 'Potasyum',
          value: 45,
          unit: 'mmol/L',
          date: '2025-07-05',
          source: 'Manuel Poliklinik Girişi',
        },
        {
          id: 'obs-305',
          parameter: 'eGFR',
          value: 38,
          unit: 'mL/min/1.73m2',
          date: '2025-07-05',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-306',
          parameter: 'ALT',
          value: 26,
          unit: 'U/L',
          date: '2025-07-05',
          source: 'Merkez Poliklinik LIS',
        },
      ],
    },
  },
  {
    id: 'case-4-alert-fatigue',
    title: 'Alarm Yorgunluğu Önleme: Sınırda Bulguların Bastırılması',
    shortBadge: '0 ALARM · SUPPRESSED',
    clinicalStory:
      '42 yaşında diyabet ilacı kullanmayan sağlıklı kontrol hastasında tek seferlik 108 mg/dL açlık glukozu ve izole 46 U/L ALT yüksekliği saptanmıştır; diğer tüm parametreler normal sınırlardadır.',
    engineeringHighlight:
      'R07 gürültü bastırma kuralı gereksiz CRITICAL/WARNING pop-up’ı üretmez; hekimi yormamak için bulguları şeffaf biçimde Audit Log’a SUPPRESSED olarak kaydeder.',
    expectedOutcomeSummary:
      '0 CRITICAL, 0 WARNING; R07 Audit Log’da SUPPRESSED olarak kayıtlı, 0 karantina.',
    input: {
      patient: {
        id: 'demo-pat-04',
        name: 'Emre Aksoy (Sentetik)',
        birthDate: '1983-06-14',
        gender: 'male',
      },
      medications: [
        {
          id: 'med-401',
          name: 'Amlodipin 5 mg',
          status: 'active',
          dose: '5 mg',
          frequency: '1x1',
          startDate: '2024-01-20',
        },
      ],
      observations: [
        {
          id: 'obs-401',
          parameter: 'Glukoz',
          value: 108,
          unit: 'mg/dL',
          date: '2025-07-12',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-402',
          parameter: 'ALT',
          value: 46,
          unit: 'U/L',
          date: '2025-07-12',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-403',
          parameter: 'eGFR',
          value: 92,
          unit: 'mL/min/1.73m2',
          date: '2025-07-12',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-404',
          parameter: 'Kreatinin',
          value: 0.78,
          unit: 'mg/dL',
          date: '2025-07-12',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-405',
          parameter: 'Hemoglobin',
          value: 14.1,
          unit: 'g/dL',
          date: '2025-07-12',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-406',
          parameter: 'Potasyum',
          value: 4.2,
          unit: 'mmol/L',
          date: '2025-07-12',
          source: 'Merkez Poliklinik LIS',
        },
        {
          id: 'obs-407',
          parameter: 'HbA1c',
          value: 5.4,
          unit: '%',
          date: '2025-07-12',
          source: 'Merkez Poliklinik LIS',
        },
      ],
    },
  },
];

export function getDemoCaseById(id: string): DemoCase | undefined {
  return DEMO_CASES.find((demo) => demo.id === id);
}
