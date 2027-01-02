# 200 user stories

Forty stories for each of five people. Each row names the check that proves it: `file` › words of the test's title;
`__tests__/docs/coverage.test.ts` fails when a cited check disappears. The `US-nn` numbers inside the browser scripts are
older and separate.

## Visitor (no account)

| # | As this person I can… | so that… | Checked by |
| --- | --- | --- | --- |
| S001 | see the season and today's feast on the home page | I know where we are in the Church's year | `scripts/e2e-user-stories.mjs` › Home loads with today's liturgical season badge |
| S002 | use the site in Arabic without choosing anything | I can read at once | `__tests__/lib/i18n.test.ts` › has the same keys in every locale |
| S003 | switch to English and stay on the same page | I do not lose my place | `scripts/e2e-next-stage.mjs` › Changing the language keeps the page and its parameters |
| S004 | read the interface for Coptic readers in a real Coptic font | the letters are right | `scripts/e2e-next-stage.mjs` › Coptic interface: LTR, Coptic text in a loaded Coptic font |
| S005 | follow English links that stay in English | I am not thrown back into Arabic | `scripts/e2e-next-stage.mjs` › English visitor: LTR, English interface, links stay in English |
| S006 | get a page with a heading when an address is wrong | I find a way home | `scripts/e2e-user-stories.mjs` › Unknown page: 404 with a heading and a way home |
| S007 | choose light or dark | my eyes rest | `scripts/e2e-user-stories.mjs` › Settings: dark mode applies and persists |
| S008 | choose the colours of a feast | the app looks like the season | `scripts/e2e-user-stories.mjs` › Choose a liturgical theme in settings; it survives a reload |
| S009 | let the colours follow the Church's day | I need do nothing | `__tests__/lib/liturgical-themes.test.ts` › auto mode picks today's occasion |
| S010 | make the letters bigger and find them bigger on the next page | I can read without glasses | `scripts/e2e-next-stage.mjs` › Reading controls: the size survives a reload |
| S011 | use every page with the keyboard | I do not need a mouse | `__tests__/lib/a11y.test.ts` › styles keyboard focus and honours reduced motion |
| S012 | jump over the menu with the first Tab | I reach the text at once | `scripts/e2e-next-stage.mjs` › Skip link, and no WCAG 2.1 AA violations found by axe |
| S013 | use it with a screen reader | each page tells its name and parts | `scripts/e2e-next-stage.mjs` › no WCAG 2.1 AA violations found by axe on 20 pages |
| S014 | turn off movement | nothing makes me dizzy | `scripts/e2e-motion.mjs` › reduced motion: the eagle simply appears |
| S015 | use it on a 360 px phone | nothing is cut | `scripts/e2e-user-stories.mjs` › No horizontal overflow on key pages |
| S016 | install it on my iPhone with clear steps | it opens like an app | `scripts/e2e-next-stage.mjs` › iPhone: install steps, splash screens, icons |
| S017 | open it from Facebook and learn how to reach the real browser | sound and installing work | `scripts/e2e-next-stage.mjs` › Facebook's browser: a banner explains |
| S018 | find a page in a search engine with a right title and description | I open what I looked for | `__tests__/lib/route-metadata.test.ts` › every &lt;title> is unique per locale |
| S019 | share a link and see a picture and the page's own words | my friend knows what it is | `__tests__/lib/route-metadata.test.ts` › a shared link of any page shows a picture |
| S020 | see the average of the reviews and read the latest | I know what others think | `scripts/e2e-community.mjs` › home: average, number and latest reviews |
| S021 | be asked to sign in when I want to write a review | I understand why | `scripts/e2e-community.mjs` › visitors without an account are asked to sign in |
| S022 | read the community's rules without an account | I know what is allowed | `scripts/e2e-moderation.mjs` › the guidelines are open to everybody |
| S023 | be led back to the page I wanted after signing in | I do not search for it again | `scripts/e2e-moderation.mjs` › a visitor is asked to sign in and comes back here |
| S024 | report a problem from the error message itself | somebody can fix it | `scripts/e2e-community.mjs` › the report reaches the owner with its context |
| S025 | read an error in plain words with what to do next | I am not lost | `__tests__/lib/error-catalog.test.ts` › %s explains itself in Arabic and English |
| S026 | read the privacy page and the terms in my language | I know what is kept | `scripts/e2e-design.mjs` › info pages: both languages, contents list |
| S027 | play the first stage of the Orthodox Knight without an account | I can try it | `scripts/e2e-user-stories.mjs` › Orthodox Knight: play stage 1 end to end |
| S028 | join a quiz with a code from a friend | we play together | `__tests__/lib/resilience.test.ts` › limits a quiz code to the longest valid one |
| S029 | send an anonymous question by a link | I can ask shyly | `__tests__/api/forms-saraha.test.ts` › send_message goes through the DB function |
| S030 | be told that the chat needs an account | I do not write in vain | `scripts/e2e-user-stories.mjs` › Chat: signed-out users see the sign-in wall |
| S031 | hear a hymn at once | I learn its tune | `scripts/e2e-user-stories.mjs` › Hymns: audio uses a real URL |
| S032 | see something at once on a slow line | I know it is coming | `scripts/e2e-design.mjs` › a slow connection shows a skeleton, and nothing jumps |
| S033 | press Retry when the line comes back | I go on | `scripts/e2e-next-stage.mjs` › a dead connection ends in Retry that works |
| S034 | open the app on a plane after one visit | the core pages open | `__tests__/lib/offline-pwa.test.ts` › covers the core offline routes |
| S035 | print a prayer without menus and buttons | the sheet is clean | `scripts/e2e-next-stage.mjs` › Printing: white background, no menus or buttons |
| S036 | create an account with a clean address and name | small typing slips do no harm | `__tests__/lib/auth-flow.test.ts` › creates a valid account, with a clean address and name |
| S037 | learn when I must confirm my address first | I look in my mail | `__tests__/lib/auth-flow.test.ts` › says when the address must be confirmed first |
| S038 | receive the verse of the day as a notification only if I asked | I am not disturbed | `__tests__/lib/design-system.test.ts` › reach only the people who switched them on |
| S039 | turn notifications on later with clear steps | I can change my mind | `scripts/e2e-next-stage.mjs` › Notifications denied: clear steps to turn them on again |
| S040 | be sure no cookie-reading outside site can act for me | I am safe | `__tests__/lib/production-fixes.test.ts` › refuses cross-site browsers |

## Regular reader

| # | As this person I can… | so that… | Checked by |
| --- | --- | --- | --- |
| S041 | read a chapter of the Bible | I pray with it | `scripts/e2e-user-stories.mjs` › Bible page renders a chapter |
| S042 | choose a book and go to the next chapter | I read in order | `scripts/e2e-design.mjs` › Bible: next chapter, book picker, Coptic, verse actions, search |
| S043 | read Arabic, English and Coptic side by side | I compare them | `__tests__/lib/bible-chunks.test.ts` › stands under the Arabic verse that says the same |
| S044 | find the deuterocanonical books too | the Bible is whole | `__tests__/data/bible-source.test.ts` › every abbreviation is unique |
| S045 | read Isaiah 53 under the name of Isaiah | names and texts agree | `scripts/e2e-user-stories.mjs` › Bible: Isaiah 53 is Isaiah |
| S046 | search a word without tashkeel | I find the verse | `__tests__/lib/bible-data.test.ts` › verse text is present and searchable after normalisation |
| S047 | return to the chapter where I stopped | I lose no time | `__tests__/lib/design-system.test.ts` › ignores a stored place that does not exist |
| S048 | mark verses and copy them with their reference | I can quote them | `__tests__/lib/design-system.test.ts` › cites every selected verse |
| S049 | hear a verse read aloud, pause it and change its speed | I listen while I work | `scripts/e2e-next-stage.mjs` › Read aloud: plays, pauses, changes speed, stops |
| S050 | hear it on an iPhone too | my phone is not left out | `scripts/e2e-next-stage.mjs` › Read aloud in the Safari engine |
| S051 | see a new verse each day | I keep a habit | `scripts/e2e-next-stage.mjs` › Verse of the Day comes from random.xls |
| S052 | save a verse I love | I find it again | `__tests__/lib/daily-verse.test.ts` › keeps the verses without a whole Coptic text for the people who saved them |
| S053 | share a verse as a picture in one of three Coptic looks | it is beautiful to send | `scripts/e2e-content.mjs` › logo at the top left |
| S054 | choose a square, tall or wide picture | it fits where I post it | `scripts/e2e-content.mjs` › the picture is saved |
| S055 | put Arabic, English and Coptic on one picture | all my friends can read it | `__tests__/lib/verse-card.test.ts` › three languages share one picture |
| S056 | see the eagle carry the verse in, once a day | it delights and does not disturb | `scripts/e2e-motion.mjs` › once: not again in another tab or after a reload |
| S057 | switch the eagle off | the page stays still | `__tests__/lib/eagle.test.ts` › does not fly when it is switched off |
| S058 | read today's Katameros: psalm, Gospel, epistles, Acts | I am ready for the Mass | `__tests__/lib/katameros.test.ts` › gives every service of an ordinary day in three languages |
| S059 | read the readings of any other date | I prepare a lesson | `scripts/e2e-content.mjs` › : the readings |
| S060 | read the prophecies in the Great Fast | I follow the Church | `__tests__/lib/katameros.test.ts` › gives the prophecies of the Great Fast |
| S061 | read the hours of Holy Week from the readings page | I pray the Pascha | `scripts/e2e-content.mjs` › no praise, the hours take its place |
| S062 | read the synaxarium of the day | I know the saint of the day | `__tests__/data/integrity.test.ts` › Deir El-Surian edition: every day present |
| S063 | open the synaxarium on the right Coptic day | the stories are of today | `__tests__/data/integrity.test.ts` › round-trips every day from 2020 to 2031 |
| S064 | see today marked on the calendar | I find the date at once | `scripts/e2e-user-stories.mjs` › Calendar marks today (Cairo date) |
| S065 | see the fasts and feasts, fish allowed or not | I keep the fast rightly | `__tests__/lib/liturgical-engine.test.ts` › today (2026-12-12) is Kiahk, Kiahk tune, Nativity fast with fish |
| S066 | pray the Agpeya hour of now | I pray on time | `scripts/e2e-user-stories.mjs` › Agpeya |
| S067 | open the ready prayers | I find words to pray | `scripts/e2e-user-stories.mjs` › Prayers |
| S068 | keep the screen on while I pray | it does not go dark | `scripts/e2e-next-stage.mjs` › Keep the screen awake |
| S069 | save everything for reading without a connection | I read in the desert | `scripts/e2e-offline-download.mjs` › Download All: progress counts real files |
| S070 | see for each section whether it is saved | I trust it on the road | `scripts/e2e-design.mjs` › offline section shows a state for each section |
| S071 | open today's prayers offline after one press | the church has no signal | `__tests__/lib/offline-pages.test.ts` › fetches what is missing, counts files already |
| S072 | read the readings offline | I follow the service | `__tests__/lib/offline-pages.test.ts` › shows the saved page at its own address |
| S073 | get the new version without losing what I saved | I am never left empty | `__tests__/lib/offline-pages.test.ts` › are kept in the reader's language, and a new version replaces them all |
| S074 | hear hymns while the page stays open, one sound at a time | they do not overlap | `scripts/e2e-next-stage.mjs` › One sound at a time |
| S075 | go back with the phone's gesture to where I was | I keep my place | `scripts/e2e-motion.mjs` › the scroll position returns |
| S076 | see the arrow point the right way in my language | it feels natural | `scripts/e2e-motion.mjs` › Arabic: the arrow points right, 44 px target |
| S077 | search the hymns by name | I find the tune | `__tests__/lib/arabic-search.test.ts` › folds hamza forms, ya and ta marbuta |
| S078 | use the phone turned on its side | the text fits | `scripts/e2e-next-stage.mjs` › Rotation, 200% zoom and swiping slides |
| S079 | read the articles | I learn more | `scripts/e2e-smoke.mjs` › page-loads clean |
| S080 | have my settings on all my devices | I set them once | `__tests__/lib/design-system.test.ts` › the account wins on a new device |

## Deacon and cantor

| # | As this person I can… | so that… | Checked by |
| --- | --- | --- | --- |
| S081 | open today's Mass with the right rite | I do not choose wrongly | `__tests__/lib/liturgical-engine.test.ts` › annual book variant follows the seasonal litany |
| S082 | see who speaks: priest, deacon, people or reader | I answer in my turn | `__tests__/data/liturgy-roles.test.ts` › is the deacon's |
| S083 | see the priest's prayer marked as his, also after an answer | nobody takes his part | `__tests__/data/liturgy-roles.test.ts` › is the priest's |
| S084 | see the people's answers in the Institution | the people answer together | `__tests__/data/liturgy-roles.test.ts` › is the people's |
| S085 | filter the book to my role | I see only my lines | `scripts/e2e-smoke.mjs` › roles [ |
| S086 | have the Liturgy of the Faithful with its three reconciliations and anaphoras | any liturgy can be prayed | `__tests__/data/liturgy-books.test.ts` › the Liturgy of the Faithful distinguishes priest, deacon and people |
| S087 | read the Coptic in real Unicode | I can copy and search it | `__tests__/data/liturgy-books.test.ts` › every verse is Unicode Coptic |
| S088 | read the Coptic in Arabic letters | I can sing before I can read Coptic | `scripts/e2e-smoke.mjs` › roles [ |
| S089 | pray the hours before the Mass that belong to the day | they are neither missing nor too many | `__tests__/lib/liturgy-books.test.ts` › prays only hours that the day's own Mass deck links to |
| S090 | find the hours of a day in Lent from the Third to Compline | the long days are whole | `__tests__/lib/liturgical-engine.test.ts` › fixed seasons |
| S091 | find the readings of the day inside the Mass | I do not open another page | `__tests__/data/liturgy-books.test.ts` › weekday readings on a weekday, Sunday readings on a Sunday |
| S092 | take Aspasmos Adam or Watos by the day | the tune is right | `__tests__/data/liturgy-books.test.ts` › Aspasmos Adam on Sunday |
| S093 | find the distribution hymns of the season | we sing what fits | `__tests__/lib/liturgy-books.test.ts` › gives the distribution the Mass deck links to |
| S094 | open the raising of evening incense | I serve Vespers | `__tests__/lib/liturgy-books.test.ts` › raises the evening incense of Lent for the Sundays only |
| S095 | open the raising of morning incense | I serve Matins | `__tests__/data/liturgy-books.test.ts` › all days composed |
| S096 | sing the vespers praise with the Theotokia of the evening | the right day is sung | `__tests__/lib/liturgy-books.test.ts` › shows in the vespers praise the Theotokia of the evening |
| S097 | sing the midnight praise of an ordinary week | the four canticles are in order | `scripts/e2e-content.mjs` › : the praise book |
| S098 | sing the midnight praise of Kiahk | the seven and four are there | `__tests__/lib/liturgy-books.test.ts` › takes the Theotokia of the season |
| S099 | sing the morning praise with its doxology | dawn is kept | `__tests__/lib/liturgy-books.test.ts` › does not sing the morning doxology on the three nights |
| S100 | find the psali and doxology of a feast | the feast is honoured | `__tests__/lib/liturgy-books.test.ts` › gives a feast its own Psali, Adam or Watos by the weekday |
| S101 | find the praise of the night of Joyous Saturday | the vigil is whole | `__tests__/lib/liturgy-books.test.ts` › has none from Monday to Friday of Holy Week, and Joyous Saturday's own night |
| S102 | pray the blessing of the water on the Theophany, Covenant Thursday and the Apostles' feast | the basin is served | `__tests__/lib/liturgy-books.test.ts` › blesses the water before matins at the Theophany |
| S103 | pray the Kneeling prayer at Pentecost | the evening is whole | `__tests__/lib/liturgy-books.test.ts` › puts the evening of the Resurrection after its Mass, with the evening of Pentecost's Kneeling |
| S104 | pray the veneration of St. Mary with the day's psalm and Gospel | it is not out of date | `__tests__/lib/liturgy-books.test.ts` › reads the day's own vespers psalm and Gospel in the veneration of St. Mary |
| S105 | serve the 29th of each month in the festive rite | the Lord's feasts are kept | `__tests__/lib/liturgy-books.test.ts` › keeps the 29th festive |
| S106 | serve Carnival Sunday with its own service | the fast begins well | `__tests__/lib/liturgy-books.test.ts` › has Carnival Sunday's own service |
| S107 | open the service of any other date | I prepare the coming week | `scripts/e2e-content.mjs` › : the Mass book |
| S108 | read slides one by one, turning like a book | I follow at the lectern | `scripts/e2e-smoke.mjs` › flip mode ok |
| S109 | keep the screen on through a long service | I do not touch it | `__tests__/lib/a11y.test.ts` › requests the screen lock when enabled |
| S110 | read in the dark church in dark colours | I disturb nobody | `scripts/e2e-user-stories.mjs` › Settings: dark mode applies and persists |
| S111 | make the letters larger for the lectern | I read from a distance | `__tests__/lib/a11y.test.ts` › is mounted on the Mass, Tasbeha, Agpeya and Bible readers |
| S112 | use the books without a signal | walls of stone do not matter | `scripts/e2e-offline-core.mjs` › offline checks passed |
| S113 | have today's service saved ahead | I am ready before I arrive | `__tests__/lib/katameros.test.ts` › names every book a day needs, for the copy on the device |
| S114 | listen to a hymn from the hymn library | I learn it | `scripts/e2e-audio.mjs` › laptop |
| S115 | read a hymn's words while it plays | I sing along | `__tests__/lib/coptic-legacy.test.ts` › public/data/hymns.json has no legacy-encoded Coptic |
| S116 | never see a slide's button among the prayers | the text is only prayer | `__tests__/data/liturgy-roles.test.ts` › the slides' back button is not part of any prayer |
| S117 | trust that no day of ten years lacks its Mass | I can plan ahead | `__tests__/lib/liturgy-books.test.ts` › always has the Mass, its distribution and no part twice |
| S118 | make a set of slides for a lesson | I teach the children | `__tests__/lib/model-router.test.ts` › slides: a model returning no slides is skipped |
| S119 | prepare a lesson with help | I save an evening | `__tests__/lib/model-router.test.ts` › preparation: total outage |
| S120 | draw an icon with the right attributes of the saint | the picture teaches truly | `__tests__/lib/icon-prompts.test.ts` › does not match on shared titles alone |

## Community member (signed in)

| # | As this person I can… | so that… | Checked by |
| --- | --- | --- | --- |
| S121 | write a prayer request | others pray with me | `__tests__/api/community.test.ts` › stores a post for review |
| S122 | see that my post waits for review | I know it was not lost | `scripts/e2e-moderation.mjs` › the author sees the post waiting |
| S123 | hide my name | I can ask freely | `scripts/e2e-moderation.mjs` › after the approval others read it, without the name |
| S124 | tell others I prayed for them | they are comforted | `scripts/e2e-moderation.mjs` › the prayer is remembered |
| S125 | comment on a post at once | the talk is alive | `scripts/e2e-moderation.mjs` › a clean comment appears at once |
| S126 | be told why a text was refused, and keep it | I correct it | `scripts/e2e-moderation.mjs` › a disguised obscenity comes back with the reason, the text is kept |
| S127 | report a post that hurts | the place stays clean | `__tests__/api/community.test.ts` › praying for and reporting need a post that is public |
| S128 | read why my post was not published | I learn the rule | `scripts/e2e-moderation.mjs` › the author reads why |
| S129 | delete my own post | it is mine | `scripts/e2e-moderation.mjs` › and can delete it |
| S130 | write without a connection | it is sent when I am back | `scripts/e2e-moderation.mjs` › a post written without a connection arrives once |
| S131 | be given people to call when I am in danger | I am not alone | `scripts/e2e-moderation.mjs` › a cry for help is answered with people to call |
| S132 | quote the Bible freely | no verse is refused | `__tests__/lib/community-moderation.test.ts` › lets the whole Bible through |
| S133 | write one review and change it later | my opinion can grow | `scripts/e2e-community.mjs` › changing it keeps one review per account |
| S134 | delete my review and write a new one | I start again | `scripts/e2e-community.mjs` › a deleted review can be written again |
| S135 | read all reviews in pages of ten | they load fast | `scripts/e2e-community.mjs` › members see a page of ten |
| S136 | ask the assistant about the faith and see its sources | I can check them | `__tests__/api/chat-route.test.ts` › falls back to the next model when the first produces nothing; sends citations |
| S137 | ask what today is | the answer knows the Coptic day | `__tests__/lib/chat-context.test.ts` › tells the model what today is in the Coptic calendar |
| S138 | be told when no source was found | I am not misled | `__tests__/api/chat-route.test.ts` › no retrieved passage |
| S139 | find my conversation after a reload | I go on | `scripts/e2e-next-stage.mjs` › Chat answers with the first model down and the second over quota, and survives a reload |
| S140 | get the same answer quickly when I ask it again | I do not wait twice | `__tests__/api/chat-route.test.ts` › identical first-turn question is served from the answer cache |
| S141 | create a quiz and play it with my class | we learn with joy | `__tests__/api/quiz-security.test.ts` › returns answers to the owner |
| S142 | trust that players cannot see the answers | the game is fair | `__tests__/api/quiz-security.test.ts` › never leaks the correct answer in the response |
| S143 | pass a stage of the Knight and open the next | I go forward | `__tests__/lib/quiz-stages.test.ts` › progress: 70% passes and unlocks the next stage |
| S144 | earn badges for my points | I am encouraged | `__tests__/lib/quiz-results.test.ts` › gives the badges the points earn |
| S145 | play the Knight offline and get my result later | the road is not lost time | `__tests__/lib/quiz-results.test.ts` › waits for the ungraded answers |
| S146 | have my totals joined from two devices | no point is lost | `__tests__/lib/quiz-results.test.ts` › merges the account's totals |
| S147 | go on with an exam after a reload | I do not begin again | `__tests__/lib/exam-run.test.ts` › is returned for the same exam only |
| S148 | make a form for my church and see its answers | the trip is organised | `__tests__/api/forms-saraha.test.ts` › create_form inserts with the session user id |
| S149 | let another servant manage my form | we share the work | `__tests__/api/forms-saraha.test.ts` › add_admin is owner-only |
| S150 | trust that nobody else lists my forms | they are private | `scripts/e2e-user-stories.mjs` › another user's forms cannot be listed by userId |
| S151 | read my anonymous messages, and only I | they are for me | `__tests__/api/forms-saraha.test.ts` › inbox: 401 without a session |
| S152 | stop a flood of anonymous messages | I am not harassed | `__tests__/api/forms-saraha.test.ts` › floods are rate limited |
| S153 | change my name and settings offline | they are sent later | `scripts/e2e-offline-download.mjs` › a change made offline waits on the device and says so |
| S154 | know when the waiting change was sent | I am at ease | `scripts/e2e-offline-download.mjs` › it is sent by itself, once, when the connection is back |
| S155 | get one notification, not two, on my phone | I am not annoyed | `__tests__/lib/notifications.test.ts` › our own push → 1 |
| S156 | switch off one kind of notification | I keep the others | `__tests__/lib/notifications.test.ts` › targets everyone except people who switched the category off |
| S157 | use the app in two tabs | they agree | `scripts/e2e-next-stage.mjs` › Two open tabs share one worker |
| S158 | sign in and return to where I was | I lose nothing | `__tests__/lib/auth-flow.test.ts` › return with %s |
| S159 | be protected from someone guessing my password | my account is safe | `__tests__/lib/auth-throttle.test.ts` › allows 2 free failures, then locks |
| S160 | like an article once | the number is honest | `__tests__/lib/production-fixes.test.ts` › limits per key regardless of IP |

## Admin

| # | As this person I can… | so that… | Checked by |
| --- | --- | --- | --- |
| S161 | be recognised by my confirmed address only | nobody else gets in | `__tests__/api/routes.test.ts` › isAdminUser requires a confirmed e-mail |
| S162 | lose access when the setting is missing, not gain it | mistakes are safe | `__tests__/api/routes.test.ts` › isAdminUser fails closed when the env var is missing |
| S163 | see the queue of posts that wait | I decide quickly | `__tests__/api/community.test.ts` › is for signed-in members; the queue is for the admin |
| S164 | see cries for help first | the urgent is first | `scripts/e2e-moderation.mjs` › a cry for help is first in the queue |
| S165 | receive an e-mail for an urgent post | I act the same hour | `__tests__/api/community.test.ts` › a cry for help is stored, answered with help and mailed as urgent |
| S166 | receive one e-mail for a new post | I need not watch the page | `__tests__/api/community.test.ts` › a post replayed by the offline queue is accepted once and mailed once |
| S167 | approve a post | it is published | `__tests__/api/community.test.ts` › the admin decides and stops an account |
| S168 | refuse a post with a reason | the author learns | `scripts/e2e-moderation.mjs` › the author reads why |
| S169 | see who wrote an anonymous post | I can help that person | `scripts/e2e-moderation.mjs` › the admin sees who asked not to be named |
| S170 | stop an account that harms | the others are protected | `__tests__/api/community.test.ts` › the admin decides and stops an account, never their own |
| S171 | rely on three reports hiding a post at night | harm does not wait for me | `scripts/e2e-moderation.mjs` › three reports hide it |
| S172 | be the only one with that page | members cannot reach it | `scripts/e2e-moderation.mjs` › nor to its page |
| S173 | get an e-mail for each new review | I can thank the writer | `scripts/e2e-community.mjs` › the owner gets one e-mail |
| S174 | get an e-mail when a review changes | I see progress | `scripts/e2e-community.mjs` › the change is e-mailed |
| S175 | get problem reports with page, browser and time | I can repeat the fault | `__tests__/api/report-issue.test.ts` › sends one cleaned e-mail through Resend |
| S176 | never receive a password or token in a report | I hold no secrets | `scripts/e2e-community.mjs` › no password or token in it |
| S177 | read old feedback with its private fields | I can answer | `__tests__/lib/feedback-privacy.test.ts` › admin sees the full row |
| S178 | keep those fields from everybody else | their privacy is kept | `__tests__/lib/feedback-privacy.test.ts` › other signed-in users are treated like anonymous viewers |
| S179 | be told in the page when a migration was not run | I know what to do | `__tests__/api/community.test.ts` › a missing migration says so |
| S180 | run a migration twice without harm | I need not remember | `__tests__/lib/bible-data.test.ts` › is idempotent (guards on every create/drop) |
| S181 | keep the Bible table read-only | no one can change Scripture | `__tests__/lib/bible-data.test.ts` › enables RLS and grants SELECT only |
| S182 | trust that jobs run only with their secret | nobody sends pushes for me | `__tests__/api/routes.test.ts` › send-mass-notification rejects 'Bearer undefined' |
| S183 | have the daily verse pushed once | readers trust it | `__tests__/lib/notifications.test.ts` › daily-verse: Vercel cron + GitHub Actions + a curl retry |
| S184 | get a clean answer when push is not set up | the logs are quiet | `__tests__/lib/notifications.test.ts` › is a clean 503 when push is not configured |
| S185 | change the AI model by a setting | I need no release | `__tests__/lib/model-router.test.ts` › uses the built-in chain, a task override, or the shared default |
| S186 | have the next model answer when a quota ends | visitors notice nothing | `__tests__/lib/model-router.test.ts` › fails over 429 |
| S187 | limit the cost of AI for each visitor | the bill stays small | `__tests__/lib/abuse-guards.test.ts` › enforces per-minute then per-day caps |
| S188 | limit answers at the same time | one person cannot take all | `__tests__/api/chat-route.test.ts` › more than two concurrent answers per user are refused |
| S189 | never see a model named in a route | one place decides | `__tests__/lib/model-router.test.ts` › has no retired model |
| S190 | build without any secret | the pipeline is simple | `__tests__/lib/supabase-admin.test.ts` › imports without env vars |
| S191 | deploy with a setting missing and still have prayers open | a slip is no disaster | `__tests__/lib/supabase-unconfigured.test.ts` › the browser client is created without its settings |
| S192 | have a sitemap without private pages | search engines see what they should | `__tests__/lib/route-metadata.test.ts` › the sitemap has the public pages in both languages |
| S193 | keep private pages out of search | names do not leak | `__tests__/lib/route-metadata.test.ts` › keeps private and per-user pages out of search engines |
| S194 | be stopped by a test when a new page has no title | nothing is forgotten | `__tests__/lib/route-metadata.test.ts` › every route exists and has its generated layout |
| S195 | be stopped by a test when a page has no loading screen | visitors never see white | `__tests__/lib/design-system.test.ts` › every page has a loading screen |
| S196 | be stopped by a test when a text lacks a translation | languages stay equal | `__tests__/lib/i18n.test.ts` › uses the same placeholders in every locale |
| S197 | be stopped by a test when a route shows error text | nothing leaks | `__tests__/api/error-responses.test.ts` › finds the route handlers |
| S198 | renew the liturgy data from the parish's slides | corrections reach the app | `__tests__/data/liturgy-books.test.ts` › catalog matches the deck files |
| S199 | see how much was changed recently on the home page | people see it is alive | `__tests__/api/github-latest-commit.test.ts` › returns the latest non-dependabot commit |
| S200 | rely on headers that stop framing and foreign scripts | attacks fail | `scripts/e2e-user-stories.mjs` › Security headers: CSP |
