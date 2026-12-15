"use client";

import TrackList from "@/components/audio/TrackList";

const sounds = [
  {
    monasba: "abDaodLam3y-alsla",
    name: "1. سنة الصلاة",
    duration: "32:23",
    src: "/3zat/abDaodLam3y/alsla/01- سنة الصلاة.mp3",
  },
  {
    monasba: "abDaodLam3y-alsla",
    name: "2. تعقلوا واصحوا للصلوات",
    duration: "49:09",
    src: "/3zat/abDaodLam3y/alsla/02- تعقلوا واصحوا للصلوات.mp3",
  },
  {
    monasba: "abDaodLam3y-alsla",
    name: "3. الثقة فى الصلاة",
    duration: "47:06",
    src: "/3zat/abDaodLam3y/alsla/03- الثقة فى الصلاة.mp3",
  },
  {
    monasba: "abDaodLam3y-altoba",
    name: "1. اقوال عن التوبة",
    duration: "14:11",
    src: "/3zat/abDaodLam3y/altoba/أقوال عن التوبة (1) - لأبونا داود لمعي.mp3",
  },
  {
    monasba: "abDaodLam3y-altoba",
    name: "2. اقوال عن التوبة",
    duration: "11:03",
    src: "/3zat/abDaodLam3y/altoba/أقوال عن التوبة (2) - لأبونا داود لمعي.mp3",
  },
];

export default function AbDaodLam3yAltobaPlayer() {
  return <TrackList tracks={sounds.filter((s) => s.monasba === "abDaodLam3y-altoba")} />;
}
