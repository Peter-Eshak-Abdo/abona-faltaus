import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { FaArrowRight } from 'react-icons/fa';
import ReviewClient from './ReviewClient';

export default async function ReviewPage() {
  const t = await getTranslations('Misc');
  const tl = await getTranslations('Legal');
  return (
    <div className="max-w-7xl mx-auto p-4 font-sans">
      <div className="text-center mb-4">
        <Link href="/" aria-label={tl("backHome")} className="p-2 m-2 bg-zinc-200 dark:bg-zinc-800 rounded-full hover:bg-zinc-300 transition self-baseline">
          <FaArrowRight aria-hidden size={18} className="ltr:rotate-180" />
        </Link>
        <h1 className="text-3xl sm:text-4xl font-black mb-4 text-zinc-900 dark:text-zinc-100">{t("reviewTitle")}</h1>
        <p className="text-xs sm:text-sm text-zinc-500 max-w-md mx-auto">
          {t("reviewIntro")}
        </p>
      </div>
      <ReviewClient />
    </div>
  );
}
