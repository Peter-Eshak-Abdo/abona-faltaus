"use client";

import TrackList from "@/components/audio/TrackList";

const sounds = [
  {
    monasba: "melad",
    name: "في مذود البقر",
    duration: "2:15",
    src: "/tranim/05-في مذود البقر.mp3",
  },
  {
    monasba: "kyama",
    name: "قام حقاً",
    duration: "4:21",
    src: "/tranim/ترنيمة _ قـــام حــقـــاً _ .. ( 160kbps ).mp3",
  },
  {
    monasba: "kyama",
    name: "انا ديك",
    duration: "3:46",
    src: "/tranim/ترنيمة أنا ديك ( 160kbps ).mp3",
  },
  {
    monasba: "melad",
    name: "دقي يا اجراس",
    duration: "2:46",
    src: "/tranim/دقي يا اجراس .mp3",
  },
  {
    monasba: "kyama",
    name: "عند شق الفجر باكر",
    duration: "3:38",
    src: "/tranim/عند شق الفجر باكر   .mp3",
  },
  {
    monasba: "melad",
    name: "عيد ميلادك يا يسوع",
    duration: "6:55",
    src: "/tranim/عيد ميلادك يا يسوع.mp3",
  },
  {
    monasba: "kyama",
    name: "في فجر يوم الأحد",
    duration: "3:05",
    src: "/tranim/فى فجر يوم الأحد - قلب داود ( 160kbps ).mp3",
  },
  {
    monasba: "melad",
    name: "في كل عيد ميلاد",
    duration: "4:45",
    src: "/tranim/في كل عيد ميلاد.mp3",
  },
  {
    monasba: "kyama",
    name: "هذا هو اليو  الذي صنعة الرب",
    duration: "2:32",
    src: "/tranim/فيروز هذا هو اليوم الذي صنعه الرب ( 160kbps ).mp3",
  },
];

export default function MeladPlayer() {
  return <TrackList tracks={sounds.filter((s) => s.monasba === "melad")} />;
}
