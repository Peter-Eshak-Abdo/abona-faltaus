'use client';

import { useTranslations } from "next-intl";
import EagleLoader from './EagleLoader';

export default function LoadingSpinner() {
  const t = useTranslations("Chrome");
  return <EagleLoader statusText={t("loadingPage")} fullScreen={true} />;
}

