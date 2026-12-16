"use client";

import TrackList from "@/components/audio/TrackList";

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

export default function BabaShenodyPlayer() {
  return <TrackList tracks={sounds.filter((s) => s.monasba === "babaShenody")} />;
}
