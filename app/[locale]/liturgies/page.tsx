import { Metadata } from 'next';
import LiturgiesClient from '@/components/liturgies/LiturgiesClient';
import { ELNOZHA_ANNUAL_LITURGY, LITURGY_SUMMARIES } from '@/lib/liturgies';

export const metadata: Metadata = {
  title: 'القداسات الإلهية التفاعلية (الخولاجي المقدس) — منصة أبونا فلتاؤس',
  description:
    'قارئ القداسات الإلهية التفاعلي (الباسيلي، الغريغوري، الكيرلسي، والقسم والتوزيع) بمردات الكاهن والشماس والشعب مع النصوص القبطية والمعربة والعربية وربط مباشر بالألحان والهزات.',
  keywords: [
    'القداس الباسيلي',
    'القداس الغريغوري',
    'القداس الكيرلسي',
    'خولاجي',
    'مردات الشماس',
    'مردات الكاهن',
    'مردات الشعب',
    'قبطي معرب',
    'هزات الألحان',
    'أبونا فلتاؤس',
  ],
};

export default function LiturgiesPage() {
  // Server-side: the client receives the selector list + the default document only; other
  // documents are fetched on demand from /api/liturgies/[index].
  const initialIndex = Math.max(
    0,
    LITURGY_SUMMARIES.findIndex((l) => l.id === ELNOZHA_ANNUAL_LITURGY.id),
  );
  return (
    <LiturgiesClient
      summaries={LITURGY_SUMMARIES}
      initialLiturgy={ELNOZHA_ANNUAL_LITURGY}
      initialIndex={initialIndex}
    />
  );
}
