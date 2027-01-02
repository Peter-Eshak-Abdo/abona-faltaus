# Long-term roadmap

**Planning only. Nothing on this page is built.** Three projects: an encyclopedia of Coptic hymns, a phone app for the stores, and advertising
that never touches prayer. Each step has an issue with the label
[`roadmap-future`](https://github.com/Peter-Eshak-Abdo/abona-faltaus/labels/roadmap-future) in the milestone **Long-Term Roadmap**.
Outside facts were read on 2 January 2027; read the linked page again before acting on one.

| Order | Project | Why in this place | Waits for |
| --- | --- | --- | --- |
| 1 | Hymns encyclopedia | It is content the app would carry, and the main reason to install one. | Permission for the recordings |
| 2 | Phone app | Apple refuses a website in a wrapper. The offline encyclopedia is what makes it an app. | The data format of project 1 |
| 3 | Advertising | It must not shape the other two. Only when costs need it. | The owner's decision, and an own domain |

## 1. Coptic hymns encyclopedia

**Today:** 12 hymns with words in Coptic, Coptic in Arabic letters, Arabic and English; one recording each; the text follows the cantor with
times estimated by phrase; `/admin/hymns` corrects the times by tapping; pictures of the hazzat for some.

**The goal:** every hymn of the year, and for each one: the words in four columns, when it is said (متى يُقال), its meaning and story, its
hazzat, and several cantors to compare.

### Cantors

The owner named المعلم إبراهيم عياد, بولا منير, زاهر أندراوس and إبراهيم معوض. Each recording carries the cantor, the year, the source and
**the written permission**. A recording without permission is linked at its source, never copied. An archive to ask about historic recordings:
the Ragheb Moftah Collection of the US Library of Congress.

### Data, in outline

| Table | Holds |
| --- | --- |
| `hymns` | name in each language, season, service, place in the service, tune (Adam, Watos, annual, joyful, sorrowful), source of the text |
| `hymn_lines` | one row per phrase: Coptic, Coptic in Arabic letters, Arabic, English |
| `hymn_occasions` | when it is said, as the same day keys that `lib/liturgies/books.ts` already uses, so the day's hymns can be listed |
| `hymn_recordings` | cantor, file or link, length, permission, who granted it and when |
| `hymn_timings` | exists; gains the recording's id, because each cantor has their own times |
| `hymn_hazzat` | the notation as marks tied to a word, so that it can be drawn under the text; a scanned page until then |

The words come from the parish's decks or a printed book, never from memory, and someone who knows the hymns signs each one.

### Steps

1. **Rights and sources:** a permission letter, a list of cantors and their answers. No code before the first answer.
2. **Data model:** the tables above, and the 12 hymns moved into them.
3. **Words and occasions:** hymns taken from the decks, grouped by season, reviewed.
4. **Cantors side by side:** change the cantor on the same phrase; half speed; repeat a phrase.
5. **Hazzat:** choose a notation with two teachers, draw it under the words, move with the voice.
6. **Learning:** a path per season, "I know it", and a recording of yourself that stays on the device.

**Done when:** someone who serves can open tomorrow's service, see its hymns in order, and learn one from two cantors without a connection.
**Risks:** recordings that belong to others; schools that differ (show both, name both); storage, which grows with every cantor.

## 2. Phone app (React Native)

**Shape:** Expo with TypeScript in `apps/mobile`, beside the site. What moves into shared packages is the logic that has no browser in it: the
Coptic calendar, the readings, the day's books, Arabic search, hymn timing. The screens are written again. Supabase stays the same.

**What the app does better than the site:** sound with the screen locked, reliable alarms for the hours of prayer, whole sections offline, a widget
with today's date and readings.

### Facts that decide the plan

| Fact | Result |
| --- | --- |
| Apple, [guideline 4.2](https://developer.apple.com/app-store/review/guidelines/): an app must go beyond a repackaged website | No WebView wrapper. The first release needs the locked-screen player, offline prayer and the widget. |
| Apple, 1.2: posts by users need a filter, a way to report, a way to block a user, and published contact details | The community has the first two. **Blocking a user is missing**; release without the community, or add it. |
| Apple, 5.1.1(v): an account made in the app can be deleted in the app | The site's deletion is reused as a native screen. |
| Google Play: a personal account made after 13 November 2023 needs [12 testers for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) before production | Collect 15 to 20 people in the parish before the test starts. |
| [expo-audio](https://docs.expo.dev/versions/latest/sdk/audio/) (SDK 58) plays in the background, has lock-screen controls and a playlist | No other audio library. On Android the lock-screen controls must be on, or the sound stops after about 3 minutes. |

### Steps

1. **Shared packages** out of `lib/`, with their tests; the site keeps working from them.
2. **First app:** Agpeya, Bible, readings of the day, hymns with the locked screen; offline from the first start.
3. **Alarms and widget:** the seven hours, the verse of the day, Coptic date.
4. **Accounts and sync**, deletion included; favourites and notes join those of the site.
5. **Store release:** privacy forms, pictures in Arabic and English, closed test, then a slow rollout.

**Done when:** both stores carry it, and a week without a connection loses nothing but the community.
**Risks:** two interfaces to maintain (shared logic limits it); yearly store fee for Apple; content updates must not need a new release.

## 3. Advertising (Google AdSense)

**The rule, before anything else: prayer and Scripture never carry an advertisement.** It is a fixed list in code with a test, not a setting.

| Never | Possible |
| --- | --- |
| Agpeya, Bible, Mass, praise, readings, synaxarium, hymns, sermons, prayers, verse of the day, the assistant | Articles |
| Community, question box, class book, forms, quizzes, lessons, sign-in, settings (private, or used by children) | The servants' library |
| The home page | The list of articles |

- **No Auto ads.** Fixed places only, one on a page, with a reserved height so the text never jumps. The script loads on the allowed pages and nowhere
  else, so the security policy of the prayer pages does not change.
- **No personal advertising** and no tracking, because children use the site. AdSense also asks for a
  [certified consent message](https://support.google.com/adsense/answer/13554116?hl=en) for personalised ads in the EEA, the UK and Switzerland.
- **Blocked subjects:** gambling, alcohol, dating, magic and fortune-telling, politics, other religions' missions. Google says that its filter is
  [a best attempt](https://support.google.com/adsense/answer/164131?hl=en), so someone looks at the served ads every week.
- **The app** cannot use AdSense ([policy](https://support.google.com/adsense/answer/48182?hl=en)); AdMob is its counterpart. The plan is an app without ads.
- **Ask first:** is a "support the site" page enough? It costs no attention, and it may bring more.

### Steps

1. **Decision and numbers:** monthly cost, readers of the allowed pages, support page or ads; the owner and a priest decide.
2. **Foundation:** own domain, `ads.txt`, privacy text, the list of ad-free routes with its test.
3. **Trial:** one place on articles for a month; stop if reading time falls or an unfit ad appears.

**Done when:** the costs are covered and no prayer page has ever requested an ad script (a browser test proves it).
