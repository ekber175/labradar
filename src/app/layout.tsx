import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'LabRadar — Deterministik HL7 FHIR Klinik Karar Destek Prototipi',
  description:
    'Poliklinik laboratuvar ve ilaç verilerini HL7 FHIR R4 standardına dönüştüren, fizyolojik karantina uygulayan ve deterministik klinik kurallarla boylamasına trend analizi yapan CDS prototipi. Tanı veya reçete niteliği taşımaz.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="tr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-slate-50 text-slate-900 font-sans selection:bg-indigo-100 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}
