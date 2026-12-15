"use client";
import { useTranslations } from "next-intl";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Church, Users, BookOpen, Music, GraduationCap, Heart, Mail, ExternalLink } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { APP_VERSION } from "@/lib/version";
import { FaArrowRight } from "react-icons/fa";

const gmail = process.env.NEXT_PUBLIC_GMAIL;
const github = process.env.NEXT_PUBLIC_GITHUB;
const portfolio = process.env.NEXT_PUBLIC_PORTFOLIO;

export default function AboutPage() {
  const tx = useTranslations("About");
  const currentYear = new Date().getFullYear();

  return (
    <div className="min-h-screen bg-linear-to-br flex items-center justify-center p-4">
      <div className="w-full max-w-8xl space-y-4 backdrop-blur-md bg-white/10 dark:bg-black/10 rounded-2xl shadow-2xl">
        {/* Header */}
        <div className="text-center">
          <Link href="/" aria-label={tx("backToTheHomePage")} className="p-2 m-2 bg-zinc-200 dark:bg-zinc-800 rounded-full hover:bg-zinc-300 transition self-baseline">
            <FaArrowRight aria-hidden size={18} className="ltr:rotate-180" />
          </Link>
          <div className="flex justify-center">
            <div className="w-20 h-20 bg-white/30 rounded-full flex items-center justify-center">
              <Church className="w-12 h-12 text-black dark:text-white" />
            </div>
          </div>
          <h1 className="text-4xl font-bold text-black dark:text-white drop-shadow-lg">{tx("abounaFaltaousElSouriany")}</h1>
          <p className="text-xl text-black/90 dark:text-white/90 drop-shadow-md">{tx("tofa7aAppChurchOfStMary")}</p>
          <Badge variant="secondary" className="text-sm bg-white/30 text-black dark:text-white border-white/40 mt-4">
            {tx("beta", { version: APP_VERSION })}
          </Badge>
        </div>

        {/* Mission */}
        <Card className="backdrop-blur-md bg-white/20 dark:bg-black/20 shadow-xl/30 inset-shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-black dark:text-white drop-shadow-md">
              <Heart className="w-6 h-6 text-red-500" />
              {tx("ourMission")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg leading-relaxed text-black/90 dark:text-white/90">
              {tx("missionText")}
            </p>
          </CardContent>
        </Card>

        {/* Features */}
        <Card className="backdrop-blur-md bg-white/20 dark:bg-black/20 shadow-xl/30 inset-shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-black dark:text-white drop-shadow-md">
              <BookOpen className="w-6 h-6" />
              {tx("mainFeatures")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <Music className="w-8 h-8 text-blue-500 shrink-0" />
                  <div>
                    <h3 className="font-semibold text-black dark:text-white">{tx("hymnsAndSongs")}</h3>
                    <p className="text-sm text-black/80 dark:text-white/90">
                      {tx("aWideCollectionOfChurchHymns")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <BookOpen className="w-8 h-8 text-green-500 shrink-0" />
                  <div>
                    <h3 className="font-semibold text-black dark:text-white">{tx("theBible")}</h3>
                    <p className="text-sm text-black/80 dark:text-white/90">
                      {tx("readTheBibleInArabicAnd")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <GraduationCap className="w-8 h-8 text-purple-500 shrink-0" />
                  <div>
                    <h3 className="font-semibold text-black dark:text-white">{tx("quizzes")}</h3>
                    <p className="text-sm text-black/80 dark:text-white/90">
                      {tx("soloAndGroupQuizzes")}
                    </p>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <Users className="w-8 h-8 text-orange-500 shrink-0" />
                  <div>
                    <h3 className="font-semibold text-black dark:text-white">{tx("articles")}</h3>
                    <p className="text-sm text-black/80 dark:text-white/90">
                      {tx("articlesAndTeaching")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <Church className="w-8 h-8 text-red-500 shrink-0" />
                  <div>
                    <h3 className="font-semibold text-black dark:text-white">{tx("churchServices")}</h3>
                    <p className="text-sm text-black/80 dark:text-white/90">
                      {tx("liturgiesTheAgpeyaAndPrayers")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <Heart className="w-8 h-8 text-pink-500 shrink-0" />
                  <div>
                    <h3 className="font-semibold text-black dark:text-white">{tx("dailyNotifications")}</h3>
                    <p className="text-sm text-black/80 dark:text-white/90">
                      {tx("dailyVersesAndSayingsOfThe")}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Church Info */}
        <Card className="backdrop-blur-md bg-white/20 dark:bg-black/20 shadow-xl/30 inset-shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-black dark:text-white drop-shadow-md">
              <Church className="w-6 h-6" />
              {tx("aboutTheChurch")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <h3 className="font-semibold mb-4 text-black dark:text-white">{tx("churchOfStMaryIsmailia")}</h3>
                <p className="text-sm text-black/80 dark:text-white/90 mb-4">
                  {tx("aCopticOrthodoxChurch")}
                </p>
                <div className="space-y-4">
                  <p className="text-black dark:text-white"><strong>{tx("location")}</strong> {tx("egypt")}</p>
                  <p className="text-black dark:text-white"><strong>{tx("belongsTo")}</strong> {tx("copticChurch")}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Developer Info */}
        <Card className="backdrop-blur-md bg-white/20 dark:bg-black/20 shadow-xl/30 inset-shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-4 text-black dark:text-white drop-shadow-md">
              <Users className="w-20 h-20" />
              {tx("developmentTeam")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center space-y-4">
              <div>
                <h3 className="font-bold text-2xl text-black dark:text-white">{tx("abounaFaltaousElSourianyIntercessor")}</h3>
                <p className="text-black/80 dark:text-white/90">{tx("byHisIntercession")}</p>
              </div>
              <div>
                <h3 className="font-semibold text-lg text-black dark:text-white">Peter Eshak Abdo</h3>
                <p className="text-black/80 dark:text-white/90">{tx("appDeveloper")}</p>
              </div>
              <div className="flex justify-center flex-col md:flex-row gap-4">
                <Button variant="outline" size="normal" className="bg-white/30 hover:bg-white/40 border-white/40 text-black dark:text-white font-semibold" asChild>
                  <a href={`mailto:${gmail}`} className="flex items-center gap-4">
                    <Mail className="w-16 h-16" />
                    {tx("eMail")}
                  </a>
                </Button>
                <Button variant="outline" size="normal" className="bg-white/30 hover:bg-white/40 border-white/40 text-black dark:text-white font-semibold" asChild>
                  <a href={github} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4">
                    <ExternalLink className="w-16 h-16" />
                    {/* <Github className="w-16 h-16" /> */}
                    GitHub
                    <ExternalLink className="w-12 h-12" />
                  </a>
                </Button>
                <Button variant="outline" size="normal" className="bg-white/30 hover:bg-white/40 border-white/40 text-black dark:text-white font-semibold" asChild>
                  <a href={portfolio} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4">
                    <ExternalLink className="w-16 h-16" />
                    {tx("portfolio")}
                  </a>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="text-center pt-8 pb-4">
          <p className="text-black/80 dark:text-white/90">
            {tx("copyright", { year: String(currentYear) })}
          </p>
          <div className="flex justify-center gap-4 text-sm text-black/80 dark:text-white/90">
            <Button asChild className="hover:text-black transition-colors"><Link href="/privacy">{tx("privacyPolicy")}</Link></Button>
            <Button asChild className="hover:text-black transition-colors"><Link href="/terms">{tx("terms")}</Link></Button>
          </div>
        </div>
      </div>
    </div>
  );
}
