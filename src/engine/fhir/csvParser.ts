import type { RawLabObservation } from '../types';
import { normalizeText } from './normalize';

export interface CsvParseResult {
  observations: RawLabObservation[];
  parseErrors: string[];
}

type Delimiter = ',' | ';';

const HEADER_PARAM_KEYWORDS = new Set([
  'parameter',
  'parametre',
  'test',
  'lab',
  'tahlil',
  'analit',
  'kod',
  'loinc',
]);

const HEADER_VALUE_KEYWORDS = new Set(['value', 'deger', 'sonuc', 'result', 'val']);

const HEADER_UNIT_KEYWORDS = new Set(['unit', 'birim', 'units']);

const HEADER_DATE_KEYWORDS = new Set(['date', 'tarih', 'datetime', 'effectivedatetime', 'zaman']);

function detectDelimiter(line: string): Delimiter {
  let commaCount = 0;
  let semicolonCount = 0;
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === ',') commaCount += 1;
      if (ch === ';') semicolonCount += 1;
    }
  }

  return semicolonCount > 0 && semicolonCount >= commaCount ? ';' : ',';
}

function splitCsvLine(line: string, delimiter: Delimiter): { fields: string[]; error?: string } {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      if (current.trim().length > 0) {
        return { fields: [], error: 'Tırnak işareti alan ortasında beklenmedik şekilde kullanıldı.' };
      }
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  if (inQuotes) {
    return { fields: [], error: 'Kapatılmamış çift tırnak (") bulundu.' };
  }

  fields.push(current.trim());
  return { fields };
}

function isHeaderRow(fields: string[]): boolean {
  if (fields.length < 4) return false;
  const f0 = normalizeText(fields[0]);
  const f1 = normalizeText(fields[1]);
  const f2 = normalizeText(fields[2]);
  const f3 = normalizeText(fields[3]);

  const matches =
    (HEADER_PARAM_KEYWORDS.has(f0) ? 1 : 0) +
    (HEADER_VALUE_KEYWORDS.has(f1) ? 1 : 0) +
    (HEADER_UNIT_KEYWORDS.has(f2) ? 1 : 0) +
    (HEADER_DATE_KEYWORDS.has(f3) ? 1 : 0);

  return matches >= 2;
}

function isValidIsoDateString(rawDate: string): boolean {
  const trimmed = rawDate.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const check = new Date(Date.UTC(year, month - 1, day));
    return (
      check.getUTCFullYear() === year &&
      check.getUTCMonth() === month - 1 &&
      check.getUTCDate() === day
    );
  }

  const isoDateTimeMatch =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:\d{2})$/.exec(
      trimmed,
    );
  if (isoDateTimeMatch) {
    const year = Number(isoDateTimeMatch[1]);
    const month = Number(isoDateTimeMatch[2]);
    const day = Number(isoDateTimeMatch[3]);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return false;
    }
    return !Number.isNaN(Date.parse(trimmed));
  }

  return false;
}

function parseCsvNumber(rawValue: string, allowDecimalComma: boolean): number | null {
  const trimmed = rawValue.trim();
  if (trimmed.length === 0) return null;

  if (allowDecimalComma) {
    if (!/^[+-]?(\d+([.,]\d+)?|[.,]\d+)$/.test(trimmed)) {
      return null;
    }
    const normalized = trimmed.replace(',', '.');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseLabCsv(csvText: string): CsvParseResult {
  const observations: RawLabObservation[] = [];
  const parseErrors: string[] = [];

  if (typeof csvText !== 'string' || csvText.trim().length === 0) {
    return { observations, parseErrors };
  }

  const cleanedText = csvText.replace(/^\uFEFF/, '');
  const rawLines = cleanedText.split(/\r?\n/);

  let seenFirstNonEmptyLine = false;
  let obsCounter = 0;

  for (let idx = 0; idx < rawLines.length; idx += 1) {
    const lineNumber = idx + 1;
    const line = rawLines[idx].trim();

    if (line.length === 0) {
      continue;
    }

    const lineDelimiter = detectDelimiter(line);
    const { fields, error } = splitCsvLine(line, lineDelimiter);

    if (error) {
      parseErrors.push(`Satır ${lineNumber}: ${error}`);
      seenFirstNonEmptyLine = true;
      continue;
    }

    if (!seenFirstNonEmptyLine) {
      seenFirstNonEmptyLine = true;
      if (isHeaderRow(fields)) {
        continue;
      }
    }

    if (fields.length !== 4) {
      parseErrors.push(
        `Satır ${lineNumber}: 4 sütun (parameter, value, unit, date) beklenirken ${fields.length} sütun bulundu.`,
      );
      continue;
    }

    const [parameter, rawValue, unit, date] = fields;

    if (!parameter || !rawValue || !unit || !date) {
      parseErrors.push(`Satır ${lineNumber}: Zorunlu alanlardan biri boş bırakılmış.`);
      continue;
    }

    const allowDecimalComma = lineDelimiter === ';' || line.includes('"');
    const numericValue = parseCsvNumber(rawValue, allowDecimalComma);

    if (numericValue === null) {
      parseErrors.push(`Satır ${lineNumber}: Geçersiz sayısal değer ("${rawValue}").`);
      continue;
    }

    if (!isValidIsoDateString(date)) {
      parseErrors.push(
        `Satır ${lineNumber}: Geçersiz tarih biçimi ("${date}"). YYYY-AA-GG beklenir.`,
      );
      continue;
    }

    obsCounter += 1;
    observations.push({
      id: `csv-obs-${obsCounter}`,
      parameter,
      value: numericValue,
      unit,
      date,
      source: 'CSV İçe Aktarım',
    });
  }

  return { observations, parseErrors };
}
