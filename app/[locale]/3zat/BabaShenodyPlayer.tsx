"use client";
import { useTranslations } from "next-intl";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const sounds = [
  {
    monasba: "babaShenody",
    name: "مش عارف اسمية ايه",
    duration: "44:09",
    src: "/3zat/babaShenody/111111.MP3",
  },
  {
    monasba: "babaShenody",
    name: "تأمل إجذبني وراءك فنجري",
    duration: "17:42",
    src: "/3zat/babaShenody/تأمل إجذبني وراءك فنجري - البابا شنودة الثالث.mp4",
  },
  {
    monasba: "babaShenody",
    name: "تأمل دفعت لأسقط",
    duration: "15:38",
    src: "/3zat/babaShenody/تأمل دفعت لأسقط - البابا شنودة الثالث.mp4",
  },
];

const BabaShenodyPlayer: React.FC = () => {
  const tx = useTranslations("Misc");
  return (
    <div
      id="sec-babaShenody"
      className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3"
    >
      {sounds
        .filter((sound) => sound.monasba === "babaShenody")
        .map((sound, index) => (
          <Card key={`babaShenody-${index}`} className="shadow-sm pt-12 ps-12">
            <CardContent>
              <div className="flex justify-center items-center">
                <audio
                  controls
                  is="x-audio"
                  id={`babaShenody-audio-${index}`}
                >
                  <source src={sound.src} type="audio/mpeg" />
                  {tx("yourBrowserDoesNotSupportAudio")}
                </audio>
              </div>
              <div className="text-left">
                <p>
                  <span className="font-bold">{tx("speaker")} </span>البابا شنودة الثالث
                </p>
                <p>
                  <span className="font-bold">{tx("sermon")} </span>
                  {sound.name}
                </p>
                <div className="flex justify-between items-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                  >
                    {tx("details")}
                  </Button>
                  <small className="text-muted-foreground">
                    {sound.duration}
                  </small>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
    </div>
  );
};

export default BabaShenodyPlayer;
