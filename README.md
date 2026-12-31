# UNEC Students Hub

<img src="images/icon-1024.png" alt="UNEC Students Hub" width="150">

An open-source student platform built for the UNEC community.

UNEC Students Hub is a modern web platform designed to centralize academic resources, productivity tools, and student services in one place. The project aims to enhance the daily university experience by providing fast, accessible, and community-driven solutions.

**Live site:** [unecstudentshub.com](https://unecstudentshub.com) · **Latest release:** [v1.1.32](https://github.com/EricIsMyHero/ericismyhero.github.io/releases/latest)

This platform is independently developed and is not affiliated with UNEC or any official institution.

---

## Project Structure

```
ericismyhero.github.io/
│
├── index.html                  ← Main application
├── pdfs.js                     ← Exam materials index
├── manifest.json               ← Progressive Web App configuration
├── sw.js                       ← Service worker (public offline shell and push notifications)
├── CNAME                       ← Custom domain
├── robots.txt
├── sitemap.xml
├── ads.txt                     ← Advertising configuration
├── LICENCE
├── README.md
├── releases/                   ← Release notes (EN / AZ)
│
├── scripts/                    ← Application logic
│   ├── i18n.js                 ← Centralized translation system (AZ / EN)
│   ├── i18n-app.js             ← Strings of the redesigned interface (AZ / EN)
│   ├── app-core.js             ← App shell: hash router, navigation, menu drawer, bottom sheets, toasts
│   ├── app-materials.js        ← Unified subject catalogue, filters, material cards and detail
│   ├── app-screens.js          ← Home, "More" screen, news sheet, GPA actions
│   ├── data-utils.js
│   ├── ui.js
│   ├── features.js
│   ├── test-bank.js            ← Automatic electronic-test catalogue, parsing and deduplication
│   ├── pdf-loader.js           ← On-demand PDF extraction and local question cache
│   ├── pdf-reader.js           ← Continuous and horizontal PDF and text views
│   ├── curriculum.js           ← Curriculum data, navigation and completion UI
│   ├── curriculum-progress.js  ← Profile-year inference and explicit completion overrides
│   ├── compass.js              ← Student/applicant guidance, filters, reading and local bookmarks
│   ├── gpa.js
│   ├── dashboard.js
│   ├── badges.js
│   ├── timer.js
│   ├── requests.js             ← Material requests: list, public reply thread (`#/requests/<id>`), file attachments and login; notifications are optional
│   ├── payments.js             ← Support screen: online payment flow, supporters list, "My contributions"
│   ├── push.js                 ← Push notifications: opt-in card, device token (FCM), sync with the server
│   ├── splash.js               ← Launch splash controller (state machine: readiness, slow/failed states, cleanup)
│   ├── ratings.js
│   ├── chat.js                 ← AI assistant panel
│   └── firebase.js
│
├── styles/                     ← Stylesheets (loaded in this order)
│   ├── splash.css              ← Launch splash animation (first stylesheet; self-contained)
│   ├── base.css
│   ├── components.css
│   ├── features.css
│   ├── curriculum.css
│   ├── gpa.css
│   ├── dashboard.css
│   ├── chat.css
│   ├── ratings.css
│   ├── tokens.css              ← Design tokens (palette, type, spacing, radii)
│   ├── shell.css               ← Header, sidebar, bottom navigation, menu, sheets, buttons, chips
│   ├── screens.css             ← Home, Courses, material card & detail, GPA, More
│   ├── tools.css               ← Tests, Dashboard, Timer & Exams, Material Requests (list, threads, composer), Curriculum Planner
│   ├── support.css             ← Support screen and payment flow
│   └── legacy.css              ← Small adapters for remaining legacy components (AI chat …)
│
├── images/                     ← Project assets
│   ├── favicon.ico / .svg / -16.png / -32.png
│   ├── apple-touch-icon.png
│   ├── icon-any-192.png / -512.png        ← PWA icons (transparent sticker; used by the manifest, `purpose: any`)
│   ├── icon-maskable-192.png / -512.png   ← PWA icons on #00152E, logo inside the safe zone (`purpose: maskable`)
│   ├── icon-192.png / -512.png / -1024.png ← Original cream-background logo (not referenced by the manifest any more)
│   └── og-image.png            ← Social preview image
│
├── admin-panel/
│   ├── index.html              ← Administration shell and login
│   ├── admin.js / admin.css     ← Operations dashboard, accounts, requests, statistics, codes and push
│   └── workspace.js / .css      ← Content planning, task board and local JSON backups
│
├── ai-vercel/
│   ├── api/
│   │   ├── ask.js
│   │   ├── admin-data.js
│   │   ├── firebase-config.js
│   │   ├── redeem-code.js
│   │   ├── telegram-news.js    ← Latest posts of the Telegram channel for the news panel
│   │   ├── push.js             ← Web push + material request threads: subscribe / unsubscribe, req-create / req-send / file-url / delete (signed-in), stats / send / admin-* (admin) — one function
│   │   ├── payment-config.js · payment-create.js · payment-callback.js · payment-status.js
│   │   └── supporters.js · my-donations.js
│   ├── lib/                    ← Firestore REST client, payment providers (test, Epoint), shared payment logic, Web Push (FCM) helpers,
│   │                             request threads (`threads.js`), Cloudflare R2 client with AWS SigV4 (`r2.js`)
│   │
│   ├── package.json
│   ├── vercel.json
│   ├── PAYMENTS-SETUP.md       ← Payment setup guide (Azerbaijani)
│   ├── PUSH-SETUP.md           ← Push notification setup guide (Azerbaijani)
│   ├── REQUESTS-SETUP.md       ← Material request threads & file attachments setup guide (Azerbaijani)
│   └── README.md
│
└── data/                       ← Material history and Student Compass article catalogues
```

Exam materials (PDFs) are hosted on Cloudflare R2 and are not stored in this repository.

---

## Features

* 📚 Exam Materials Library — a unified subject list, newest-first ordering, search, major/format filters, favorites, clear links to each material's information page, and related PDFs from the same or other subjects
* 🎓 Major Filter — select one or several majors to see the exam materials of their subjects
* 📝 Practice Tests — automatically discovers all electronic-test PDFs from the material catalogue, prepares and caches questions from the most recently added PDF by default, with a PDF selector, a timer and answer review linking back to source PDFs. No separate subject/PDF list is maintained.
* 📊 GPA Calculator
* 📅 Curriculum Planner — 25 majors with subjects, subject codes, credits, hours, and absence limits; year filters, subject search and printable PDF views
* 📥 Material Request System — sign in and turn on notifications to post a request; anyone signed in can reply in a public thread under it, attaching files (PDF, Word, PowerPoint, Excel, TXT, images — no video, up to 3 files × 10 MB); the requester gets a push notification for every reply, and the other participants when the requester answers
* 🔔 News Panel — the latest 3 posts of the Telegram channel, plus fulfilled material requests
* 📣 Push Notifications — visitors opt in with one tap and get messages even when the site is closed; admins send them to everyone, to one language, or to one user from the admin panel
* ⏱️ Study Timer — Pomodoro (focus / short break / long break); keeps correct time even when the browser tab is in the background
* 🎯 Exam Countdown
* 💳 Support & Payments — pick an amount, pay on the bank gateway's secure page (no card data touches this site), and choose whether your name and amount appear in the public *Supporters* list; signed-in users also get *My contributions*. Runs in test mode until a payment gateway is connected, and falls back to the Birbank / m10 / QR options meanwhile
* 🤖 AI Assistant — retrieval-based answers, bilingual (AZ / EN)
* 🏆 Dashboard & Achievements — streaks, XP, badges
* 🌐 Bilingual Interface (AZ / EN)
* 🛠️ Admin Panel — responsive operations dashboard, searchable/paginated accounts with CSV export, request threads and notification results, material statistics, Student+ codes, push sending, and a content-planning workspace with table/board views and JSON backup
* 📱 Progressive Web App (PWA)
* 📲 Mobile-first Interface — bottom navigation, slide-in menu and bottom sheets on phones; a sidebar on desktop
* 🎨 11 Color Themes with a light / dark switch
* 🌙 Responsive Interface
* ⚡ Fast Performance

Currently: **74 subject groups**, **166 catalog material entries** (**159 distinct files**), **25 majors** in the curriculum planner, and **20 Student Compass articles**.

---

## Interface Architecture

The interface is a single-page app without a framework. All screens live in `index.html` and are switched by a small hash router in `scripts/app-core.js`.

| Route | Screen |
| --- | --- |
| `#/home` | Home |
| `#/materials` · `#/subject/<subject>` | Unified subject list and all materials of one subject |
| `#/materials/all` · `#/materials?q=<text>` · `#/materials/all?fav=1` | All unique materials, search, favourites and filters |
| `#/material/<subject>/<file>` · `#/extra/<file>` | Material detail without a course assignment |
| `#/tests` · `#/gpa` · `#/curriculum` · `#/requests` · `#/timer` · `#/dashboard` | Tools |
| `#/requests/<id>` | A material request and its public reply thread (the link a push notification opens) |
| `#/support` · `#/more` | Support, account and settings |
| `#/compass` · `#/compass/<article-id>` | Student Compass library and guidance articles |

* **Mobile (below 1024px):** top bar, 4-item bottom navigation (Home, Courses, Support, More), a slide-in menu and bottom sheets.
* **Desktop (1024px and above):** a persistent sidebar and the same content in a wider grid.
* **More screen:** the account card remains at the top without a duplicate profile row. Three labeled groups contain **General** (Student Compass, Contributors, Updates, Favorites, Appearance & language), **Information & policies** (About, Terms of use, Privacy policy), and **Contact & social media** (email, WhatsApp, Instagram, TikTok and Telegram). Channel links open in a new tab, and the new labels support both AZ and EN.
* **AI Student+ upgrade:** select a 7-day, 15-day, 32-day or lifetime plan, then switch between the existing Birbank and m10 QR codes. Desktop shows instructions on the left and the QR on the right; mobile stacks the plan, QR and payment steps. Plan-specific email drafts to `unecstudentshub@gmail.com` cover alternative payment and **I have paid**, including an instruction to attach a receipt image. Payment is checked manually before an activation code is emailed; the existing code redemption flow remains available.
* **Profile editing:** faculty/school and major use predefined selectors matching the year selector. The nine faculty/school names follow the official registration notice cited in Student Compass; majors come from the 25 curriculum plans. Labels support AZ and EN while saved values stay stable. Previous free-text values remain selectable until replaced.
* **Curriculum navigation:** a compact year selector shows the selected year's two semesters, with an **All** option for the complete plan. The initial view follows the course saved in the signed-in user's profile; guests and profiles without a course start at Year 1. The main table shows subject names, completion checkboxes, credits, absence limits, total contact hours and subject codes. Total hours and weekly workload are always shown in each semester heading. **Save as PDF** expands export controls. Navigation, search and manual edits work in AZ and EN.
* **Curriculum completion:** previous years are automatically shown as completed from the profile course (for example, Year 3 checks semesters I–IV). The current and future years require manual completion. Any checkbox can override the inferred state, including an unchecked subject from a previous year. Profile changes recompute the automatic state immediately without writing inferred flags to storage. Existing manual checkmarks remain compatible; explicit overrides are scoped to account and major on the current device and are included in account export/deletion.
* **Curriculum tools:** search the selected year by subject name or code and use **Search all semesters** to broaden the search. Expand **Save as PDF**, choose a year or the entire plan, then **Save as PDF**. The print view includes every subject in that scope, independent of search, with codes, credits, absence limits and total contact hours; total hours and weekly workload appear above each semester table.
* **Student Compass:** a public AZ/EN article library for students and university applicants, with audience/category filters, text search, local saved articles, reading time, update dates, practical next steps and official sources. It includes stipend amounts, four separate UNEC campus guides, the 25% resit ceiling, summer-school and repeated-course fees, and academic leave. Financial tables distinguish official stipend amounts from illustrative tuition calculations. Open it from the searchable Features directory, the desktop sidebar or More. Article filters survive navigation and reloads. The app’s cached public data makes articles readable offline after an online visit; external sources require a connection. Canonical `/compass/<id>/` pages provide full article text and sharing metadata.
* **Student+ benefits:** a bilingual, offline-capable directory of TələbəPlus offers, other local student offers and online student programmes. Preview cards show the brand, category, benefit and payment icon, with device-local favourites. Search by brand or address, or filter by category or redemption method. Details include instructions, eligibility, branches, hours and an estimated savings calculator. Maintain listings in `data/student-offers.js` and `data/student-offers-catalog.js`, with redemption and location details in `data/student-offer-details.js`. Brand artwork in `images/student-offers/` comes from Simple Icons and Iconify Logos. Match the filename and the logo list in `scripts/student-plus.js` to the offer ID when adding artwork.
* **Campus route guide:** open the campus picker from Student Compass. `data/compass-campus-routes.json` covers all 12 directions and includes stop codes, transfers and walking links. The bus legs were checked against two published AYNA data snapshots. Students can check current directions on the map before leaving. [AYNA route export](https://github.com/Huseyn-Akbar/baku-metro-app-v2/blob/11688876830e95a57e1711398550d4b1155d11d7/ayna-bus-details.json) · [AYNA stop database](https://github.com/samirmehd1yev/best_route_finding/blob/ab400661cb7a95fc4ea919d467c4e79de4a96093/data/ayna.sqlite)
* **Design tokens** are defined once in `styles/tokens.css`. The older theme variables (`--bg`, `--surface`, `--accent` …) are bridged to them, so every theme can use readable secondary text and matching foreground colors on accent backgrounds.
* **Subject material cards:** the display title, PDF icon, badges and rating stay on the card; the raw filename and direct open, download and favorite controls are removed from this view. A labeled **View details** link with an arrow opens the existing material information page, where the filename and file actions remain available. The card background also links to that page, while rating buttons keep their separate behavior. The new labels support both AZ and EN and update when the language changes.
* **Material details:** the Summary section presents factual cards without a generated description. Subject discussion and issue reporting are available from the three-dot menu; their duplicate links below Download have been removed.
* **Find in PDF** opens from the reader toolbar or Ctrl/Cmd+F. Submit a phrase to scan the text layer, then select a page number to see highlighted matches in text mode. Stop cancels the remaining pages. Image-only scans require OCR and are unsupported. Run `python3 tools/check-pdf-search.py` with Chromium and Python Playwright for the local acceptance checks.
* **Read here** opens a full-window reader. Scroll continuously in Vertical mode or swipe between pages in Horizontal mode. Use the arrow keys, page field, seek slider, rotation and zoom controls to navigate. The browser keeps the direction and last successfully rendered page on this device, separately for guests and each account. File timestamps and PDF fingerprints prevent automatic resume on a changed document. Use Start over on the detail screen or clear reading history in All materials. The reader prioritizes the selected page, keeps visible pages and prepares one adjacent page in the direction of travel after scrolling settles. It cancels obsolete work and clears discarded canvas buffers, including on close. Text mode uses the existing Rust/WASM layout helper with a JavaScript fallback and needs an embedded text layer. The reader limits each canvas to 4,194,304 pixels and 4,096 pixels per side. Pages are requested as needed, though servers without browser-visible range support can transfer the whole PDF. The original Open and Download actions remain available.
* **Related materials:** the material information page shows other PDFs from the **same subject**, excluding the open file. On phones (below 768px), this is the only recommendation group. Tablets and desktops (768px and above) show a second column with materials from **other subjects in the same course and semester**, excluding files already listed for the current subject. Each group initially shows at most **3 cards**; **See all** expands any remaining cards in place, and **Show less** collapses the group again. Empty groups show a message instead of falling back to unrelated materials.
* **News panel:** `scripts/app-screens.js` asks `GET /api/telegram-news` (`ai-vercel/api/telegram-news.js`) for the latest 3 posts of the public Telegram channel `unecstudentshub`. The function reads the channel's public web preview (`t.me/s/<channel>`), so it works for public *channels* only; the channel name can be changed with the `TELEGRAM_CHANNEL` environment variable. Responses are cached for 5 minutes on the CDN and 10 minutes in the browser.
  The first supported hashtag in the full caption selects the cover. Use `#update` for mixed release notes, `#announcement` for announcements or `#event` for events. Existing topic tags still work.
* **Launch splash:** `index.html` + `styles/splash.css` + `scripts/splash.js` show a short branded animation on the first visit (≈3.65 s: awakening → logo → network → brand reveal → dissolve) and a shorter one (≈1.6 s) for returning visitors. It is never shown on a refresh within the same session, within 30 minutes of the previous one, to search-engine crawlers, or without JavaScript. Force it with `?splash=full`, `?splash=short` or hide it with `?splash=off`. It leaves only when the animation, the DOM/first route, web fonts and the first Firebase auth state are all ready (each wait is capped); after 5 s it shows a “still loading” status, after 15 s (or if a core script fails to load) an error screen with *Try again* / *Continue anyway*. `prefers-reduced-motion` gets a static logo that fades out. The logo layers (`images/splash-*.webp`) are cut from the original `images/icon-1024.png` (transparent background, the tagline recolored white for the dark background); the logo is never redrawn in CSS. `manifest.json` uses `#00152E` for `background_color`/`theme_color` and dedicated icons (`icon-any-*` transparent, `icon-maskable-*` on the same navy) so the native launch screen of an installed PWA matches the splash; after changing the manifest an installed PWA may need to be reinstalled to pick up the new icons. Note: `tokens.css` zeroes animation/transition durations under reduced motion, so the splash overrides that for its own timing.
* **Support & payments:** `scripts/payments.js` talks to the `payment-*`, `supporters` and `my-donations` functions in `ai-vercel/`. Amounts are stored in qəpik (integers); the result shown after returning from the gateway is read from the server-side order (`?order=` is only an id); the gateway callback is signature-checked and idempotent; test-mode payments never reach the public list. If `GET /api/payment-config` reports `enabled: false` (or the server is unreachable) the screen shows the old Birbank / m10 / QR block. Setup, environment variables and the Firestore rules snippet: [`ai-vercel/PAYMENTS-SETUP.md`](ai-vercel/PAYMENTS-SETUP.md).
* **Push notifications:** `scripts/push.js` draws an opt-in card (`[data-push-box]`) in the news and settings sheets. The browser's permission prompt appears only after the visitor taps *Enable*; the script then registers `sw.js`, asks Firebase Cloud Messaging for a device token and sends it to `POST /api/push` (`ai-vercel/api/push.js`), which checks it with FCM (`validate_only`) and stores it in Firestore (`push_tokens`; signed-in users are linked by uid, the interface language is saved too). In **Admin panel → Bildirişlər** an admin can include a title, text and link and send to everyone, one language group or a single user by email. The default title is UNEC Students Hub. Large audiences are sent in chunks (the server returns a `cursor` and the panel continues from it, so nobody gets a message twice), dead tokens are removed automatically and every send is logged in `push_log`. `sw.js` shows each push (data-only messages: `title`, `body`, `url`) and focuses or opens the site on click. iPhone / iPad (iOS 16.4+) receive push only from the site added to the Home Screen. The backend is a **single** serverless function: Vercel's Hobby plan allows at most 12 functions per deployment and `ai-vercel/api/` now has exactly 12, so a new endpoint has to be merged into an existing function. Needs the `FIREBASE_VAPID_KEY` environment variable (plus the existing `FIREBASE_SERVICE_ACCOUNT` and `ADMIN_SECRET_KEY`); without it push stays off. Setup, Firestore rules and troubleshooting: [`ai-vercel/PUSH-SETUP.md`](ai-vercel/PUSH-SETUP.md).
* **Material request threads:** `scripts/requests.js` lists requests from Firestore (`material_requests`) and opens a request at `#/requests/<id>`, where replies (`material_requests/<id>/messages`) update live. The browser only **reads**; every write goes through `POST /api/push` (`req-create`, `req-send`, `file-url`, `req-delete`, `msg-delete`), which verifies the Firebase `idToken`, makes notifications optional by default (`REQUESTS_REQUIRE_PUSH=1` explicitly enables a device requirement), rate-limits, and sends the notifications. Files are uploaded by the browser straight to Cloudflare R2 through a short-lived presigned `PUT` link (the server signs it with AWS SigV4 in `ai-vercel/lib/r2.js`, no SDK); before a message is saved the server checks every file's size, type and real content (magic bytes) and deletes anything that does not match. Allowed types: `pdf doc docx ppt pptx xls xlsx txt png jpg jpeg webp`. The admin panel shows each thread with sender emails, files and, under every message, who was notified and whether it arrived. Needs the `R2_*` environment variables for attachments; setup, CORS, Firestore rules and troubleshooting: [`ai-vercel/REQUESTS-SETUP.md`](ai-vercel/REQUESTS-SETUP.md). The thread logic lives in `lib/threads.js`, which `api/push.js` loads lazily, so push keeps working even if that file is missing.
* **Material data** still comes from `pdfs.js`. PDFs are served from Cloudflare R2 and are opened or downloaded through `openFileUrl` / `downloadFileUrl` in `scripts/ui.js`. Direct downloads need CORS enabled on the R2 bucket; otherwise the file opens in a new tab.

---

## Technology Stack

```
HTML5
CSS3
JavaScript (ES6)
JSON
Progressive Web App
GitHub Pages
Cloudflare R2
Vercel Functions
Groq
Firebase
Firebase Cloud Messaging (Web Push)
DOMPurify
Formspree
Material Symbols
Google Fonts
Bank payment gateway (Epoint adapter)
```

---

## Local Development

Clone the repository.

```
git clone https://github.com/EricIsMyHero/ericismyhero.github.io.git
```

Run a local server.

```
# Python
python3 -m http.server 8080

# Node.js
npx serve .
```

Open:

```
http://localhost:8080
```

Screens are hash routes, for example `http://localhost:8080/#/courses/subjects` or `http://localhost:8080/#/gpa`.

For AI functionality, the Telegram posts in the news panel, online payments and push notifications, deploy the `ai-vercel` directory using Vercel. If the backend is unreachable the site keeps working: the panel falls back to the last cached posts or to a link to the channel.

---

## Material Addition Dates and Ordering

Materials use an `addedAt` timestamp in `pdfs.js`. All material lists, search results, favorites, extras and related-material groups show the newest additions first, before pagination or the three-card recommendation limit. Equal timestamps keep their existing catalog order; unknown dates are placed last. The source arrays and rating leaderboards keep their own order.

Historical dates are backed by [`data/material-history.json`](data/material-history.json), which records the source commit and path for each asset. Original tracked PDF uploads are used where their identity can be verified, following renames and distinguishing reused filenames. Re-uploading `pdfs.js`, changing a title or moving an entry between courses does not make an old PDF new. When no upload can be verified, the first catalog reference for that exact `pdf/` or `pdf-extra/` path is used and marked as such. Git cannot establish the original upload time of files stored only in Cloudflare R2.

For a new material, include its actual publication timestamp as `addedAt`, using ISO 8601 with a timezone (for example, `2026-10-30T15:00:00+04:00`). Keep that date when editing the material later. If the new entry is already committed, its first catalog commit can also supply the date. New uncommitted entries without a date are rejected by the sync tool rather than assigned today's date.

From the repository root, use a checkout with full Git history to sync the catalog and its provenance, then validate:

```sh
python3 tools/sync-material-dates.py
python3 tools/sync-material-dates.py --check
node --test tests/material-order.test.cjs
```

Review and commit both `pdfs.js` and `data/material-history.json` after syncing. This is a maintenance command; the static site does not query GitHub or need a build step to sort materials.

---

## Adding a Major to the Curriculum Planner

1. Add the major's semesters to `CURRICULUM_DATA` in `scripts/curriculum.js`.
2. Add its official subject codes to `CURRICULUM_CODES` in the same file.
3. Add a button with a matching `data-spec` value to the specialty grid in `index.html`.
4. Add the major's name to both `az` and `en` in `scripts/i18n.js` and reference it with `data-i18n`.
5. Map the major to its translation key in `MAJOR_I18N_KEYS` in `scripts/ui.js`, so the Courses filter shows the translated name.
6. Map the major to its translation key in `CURR_SPEC_KEYS` in `scripts/curriculum.js`, so the plan heading is translated too.

### Importing official curriculum PDFs

`data/curriculum-sources.json` maps each major to its public Cloudflare PDF. The website uses a verified snapshot of those tables, including subject codes, credits, classroom hours and semester placement. Elective alternatives count as one group. Absence limits are calculated as 25% of classroom hours in two-hour sessions; they are not a field extracted from the PDF.

To refresh the plans from Cloudflare:

```sh
python3 -m pip install -r tools/requirements-curriculum.txt
python3 tools/import-curriculum-pdfs.py --all
node tools/build-site.mjs
node --test tests/curriculum-source.test.cjs
python3 -m unittest discover -s tests -p '*_test.py'
```

You can also import a local original with `--file path/to/6004007-Menecment-1.pdf` or a public HTTPS PDF with `--url URL`. Imports record the source filename, URL (when downloaded) and SHA-256. The command checks specialty codes, all eight semesters and the 240-credit total before replacing the saved snapshot. Failed imports leave the previous snapshot intact. Ambiguous elective names require review against the existing code list. Inconsistencies already present in a source PDF are retained and flagged in the plan's source section.

Commit the updated `data/curriculum-pdf.json`, generated `data/curriculum-pdf.js` and `offline-assets.js`. The browser reads these lightweight tables and opens the original Cloudflare PDF through “About this plan”; it does not need to download and parse every PDF on each visit.

---

## Roadmap

* ✅ UI & Layout Redesign
* ✅ Redesign of the remaining older screens (Tests, Dashboard, Timer & Exams, Material Requests, Curriculum Planner)
* ✅ Support screen with an online payment flow *(test mode until a gateway contract is in place)*
* ✅ Redesign of the sign-in dialog — responsive forms, accessible password controls and translated validation
* Payment gateway go-live (Epoint), offer / refund-policy page
* ✅ AI Study Assistant
* Student Marketplace
* Academic Calendar
* Internship Board
* Student Clubs
* Discussion Forum
* ✅ Notification System — web push notifications sent from the admin panel
* ✅ Material request replies — public threads with file attachments and notifications
* Cloud Synchronization
* Mobile Application
* Analytics Dashboard
* Student Profiles
* Community Events

---

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Commit your changes.
4. Push your branch.
5. Open a Pull Request.

Suggestions, bug reports, and feature requests are always appreciated.

---

## Disclaimer

UNEC Students Hub is an independent student project.

This platform is not officially associated with UNEC.

All educational materials belong to their respective authors. Copyrighted content will be reviewed and removed upon request.

---

## License

This project is released under the MIT License unless otherwise specified.

## Site maintenance and verification

The curriculum includes subject search, printable PDF export and device-local completion tracking. After one successful online visit, the public app shell supports offline curriculum, GPA and timer tools. Downloading new PDFs and syncing account records require internet access.

Signed-in users can sync favorite materials, saved Compass articles, GPA subjects/history and exam dates across devices. `scripts/study-data.js` keeps an account-scoped offline journal; `study-load` and `study-save` actions in the existing `/api/push` function authenticate every request and store private data in `users/{uid}/study_data/main`. The existing Firebase service account configuration is sufficient. Saves merge changes against the device's last synced state and retry Firestore conflicts, preserving unrelated edits from another device. Sync runs after edits, on reconnect/focus and every 30 seconds while visible. Its status and a manual retry button are available in **More → Account data**. Existing browser-only records migrate to the first signed-in account; signing out hides its cached records. Account export and deletion include these records.

The GPA calculator uses earned credits in the weighted numerator and all attempted credits in the denominator; failed subjects earn zero credits. The predictor uses the same formula. Skipping a Pomodoro changes modes without awarding completed sessions, minutes or badges. Material issue reports include the PDF filename, URL and material-page link.

Public material pages under `materials/` provide share previews, canonical URLs and structured metadata. Opening a shared page replaces it in browser history with the matching material or extra route. With JavaScript disabled the static page retains the PDF link. Generate these pages, the sitemap and the offline asset version after changing the catalog or application assets:

```sh
python3 tools/sync-material-dates.py
node tools/build-site.mjs
node --test tests/*.test.cjs tests/*.test.mjs
python3 tools/sync-material-dates.py --check
node tools/build-site.mjs --check
```

GitHub Actions runs these checks on pushes and pull requests. A weekly or manually triggered workflow checks the live PDF links. See [service setup](ai-vercel/SERVICE-SETUP.md) for authenticated AI quotas, account export/deletion and private Firestore collections.

## Maintaining Student Compass

Edit `data/compass-unec.json` (UNEC campuses, stipends and academic procedures), `data/compass-applicants.json` and `data/compass-students.json`. Each article has a stable ID, an audience, a category, AZ/EN text, an editorial update date, practical action steps and official HTTPS sources. Sections can include a `table` with bilingual `headers` and rectangular bilingual `rows`; tables appear in both the app and public pages and are included in article search. Review the source text before changing legal, admission, financial or procedural claims. Historical announcements do not establish current deadlines or accommodation availability. Tuition examples must identify the annual programme fee, credits and applicable rate; a legal ceiling must not be presented as a confirmed flat charge. Campus information must identify the year of the official location notice. Update the article date when its content is reviewed.

Run `node tools/build-site.mjs` to regenerate `data/compass-catalog.js`, the public `compass/` pages, `sitemap.xml` and the offline asset version. Commit generated files with the source edits. `--check` validates generated outputs and article metadata, including both languages, unique IDs and approved source domains. The feature needs no new backend service, login, AI key or runtime dependency. Saved article IDs use `unec_compass_saved` in this browser and are included in the account tools’ selected local-data export and cleanup.

## Administration

Open `/admin-panel/` and use the existing `ADMIN_SECRET_KEY`. The key stays in page memory, is sent in the `X-Admin-Key` header and is cleared at logout; it is never stored in browser storage. Login does not grant new account roles or change the public app. Private API responses use `Cache-Control: no-store`. Logout aborts pending requests and clears private views.

The shell, styles and behaviour live in `admin-panel/index.html`, `admin.css` and `admin.js`. The authenticated data endpoint reuses the shared Firestore service in `ai-vercel/lib/admin.js`; no extra serverless function or npm dependency is added. Profile statistics use `solvedTests` and `lastLoginDate`, ratings use `avg`/`count`, and chat messages use `name`/`createdAt`. Missing chat parent documents remain discoverable. Account reads follow Firestore pagination and join progress in one collection-group query. A visible notice identifies capped datasets; PDF opening counts cover the latest 500 timestamped events. Read failures are displayed as errors, never zero activity.

**Content workspace:** `workspace.js` and `workspace.css` implement the supplied planning prototype inside an isolated panel. Categories cover posts, stories, release notes, material appeals, notification drafts and technical checks. Each task includes status, priority, owner, text, CTA, link, review notes, target/actual metrics and optional commit context. Create, edit, duplicate, delete, copy and table/board views are supported, along with search and filters. Tasks use device-local `unec-workspace-v1` storage, with version-1 JSON export/import for backups or transfer (maximum 2,000 tasks / 5 MB import). Imports replace the current workspace only after confirmation. Local tasks do not synchronise across browsers or admins. GitHub changes are read-only public commit data with a direct-link fallback. Drafts never publish to GitHub or social networks and never send push automatically; use the separate notification sender for a deliberate send.

Student+ code generation returns any successfully created codes if a batch fails partway through, so the operator can retain them before retrying. Codes use cryptographic randomness. Notification sending retains audience preview, confirmation, chunked delivery and per-message send history. Test these workflows with fixture responses; do not send test broadcasts or delete production data during browser verification.

### Read-only Firestore backup

`tools/firebase-firestore-backup.mjs` runs locally on Node.js 20+ without npm dependencies. Use a service-account JSON key from the source project and keep keys and exports outside the repository:

```sh
node tools/firebase-firestore-backup.mjs --key /private/source-key.json --project SOURCE_PROJECT_ID --out /private/firestore-backup.json
```

The tool checks the source project, traverses paginated collections and subcollections (including missing parent documents), preserves native Firestore field representations, refuses to overwrite an existing backup and prints a SHA-256 checksum. It does not write to Firebase. This is a live read, not a point-in-time snapshot; pause source writes and take a final export for cutover. Authentication users/password-hash configuration, Firestore rules/indexes and file contents require separate backups. Keep every export private.

### Firebase migration preflight

`tools/firebase-migration-check.mjs` and its sibling backup module perform read-only checks before a project migration. Keep both scripts in the same local folder. The default private input files are `auth-backup.json`, `firestore-backup.json`, `firebase-hash-config.txt` (the original SCRYPT hash configuration copied from the source Authentication console) and `firebase-new-key.json` (a service-account key from the destination project). Never commit or share these files.

```sh
node tools/firebase-migration-check.mjs --source OLD_PROJECT_ID --target NEW_PROJECT_ID --location FIRESTORE_REGION
```

The check rejects incomplete or mismatched backups, duplicate UIDs/paths, missing password hashes and unsupported tenant accounts; checks password hash parameters locally; then verifies the destination region, native database mode and empty Authentication/Firestore services. It writes no Firebase data and does not activate the destination. Rules, indexes, providers, authorized domains, file storage and push configuration still require a separate migration checklist before cutover.

### Restore and verify a new Firebase project

After a successful preflight, download `tools/firebase-migration-restore.mjs` alongside the two preflight scripts. Keep the original private backups and credentials in the same local folder. Copy into the explicitly named destination with:

```sh
node tools/firebase-migration-restore.mjs --source OLD_PROJECT_ID --target NEW_PROJECT_ID --location FIRESTORE_REGION --apply
```

The initial destination must be empty. A local `firebase-migration-state.json` journal fingerprints the exact inputs and allows an interrupted run to resume with the same files. Keep this journal; do not delete it to bypass a conflict. Authentication imports preserve UIDs, identity metadata and password hashes using the source SCRYPT configuration and the same base64/timestamp conversion as Firebase CLI. Imports disallow account overwrites. Firestore commits create only absent documents, preserving raw field types and redirecting internal source-project document references to the destination. Existing, different destination data stops the operation. System document create/update metadata is regenerated by Firestore; timestamp field values are preserved.

The tool verifies every account identity and every document field after copying. Password sign-in still requires a real sign-in test before cutover. Read-only verification can be rerun with `--verify` instead of `--apply`. Source writes are never performed. Keep production on the source until rules/indexes, providers/domains, sign-in tests, push credentials, storage references and final source changes are handled. The initial live backups are not point-in-time snapshots; this tool does not automatically catch up subsequent source edits.

### Local sign-in test before cutover

Export the destination web SDK configuration with `firebase apps:sdkconfig WEB APP_ID --project NEW_PROJECT_ID --out firebase-web-config.json`. After adding `localhost` to destination Authentication authorized domains, run `node tools/firebase-migration-login-test.mjs --project NEW_PROJECT_ID` from the private migration folder containing that web config and the original `auth-backup.json`. Open the printed localhost URL and test Google sign-in with an already migrated account and email/password sign-in with an existing password account. The loopback-only server exposes only the test page, public SDK config and a same-origin UID membership check; it never serves the migration directory, service-account keys, password-hash settings or backups. Credentials and Firebase tokens go directly through the browser Firebase SDK, not through the local server. Auth persistence is memory-only; the page signs out after each attempt and reads only the signed-in user profile/progress documents. Authentication itself updates last-sign-in/password migration metadata. Selecting an unimported Google account can create a new Auth user, which is reported rather than automatically deleted. Keep production on the source until real sign-in tests and final source reconciliation succeed.

### Prepare private destination environment values

After a verified restore and real sign-in tests, save the destination public Web Push certificate as `firebase-vapid-key.txt` in the private migration folder. Run `node tools/firebase-migration-env.mjs --project NEW_PROJECT_ID` alongside the destination web config, destination service-account key and verified journal. The tool validates project identities, RSA key format and the P-256 public push key, then creates `firebase-target.env` without printing secrets or contacting Vercel. Dotenv values preserve the service-account JSON and PEM newlines. Never commit or share this file. Do not import it before final source reconciliation and the planned cutover; repository pushes can trigger Vercel deployments using saved production environment variables. Optional Firebase Storage/Analytics SDK fields may be empty; existing Cloudflare R2 and standalone analytics settings are separate and must be preserved.

### Migration pause and rollback preparation

`FIREBASE_MIGRATION_MAINTENANCE=1` pauses backend APIs with HTTP 503/no-store/Retry-After, while preflights succeed. The public Firebase config exposes only the maintenance flag/project ID; the app displays a temporary pause screen before SDK initialization. Default behavior is unchanged when the flag is absent. This flag does not freeze direct Firebase client writes or Firebase Authentication: source rules and source web API-key controls must be handled separately before taking a final cutover snapshot.

`node tools/firebase-migration-freeze-prepare.mjs --source OLD_PROJECT_ID` saves separate source-rule rollback files, source client configuration and deny-all freeze-rule/config files in the private migration folder. It only prepares local files and reads public configuration; it never deploys rules, modifies keys or changes Vercel settings. Do not activate a pause until the final reconciliation tools, rollback plan and source authentication freeze are ready.

### Final source catch-up

`tools/firebase-migration-cutover.mjs` uses the unchanged original backups/verified journal, fresh source exports and the actual destination. Download it alongside the current restore module. `--plan --source OLD --target NEW` is read-only and defaults to `auth-latest.json`/`firestore-latest.json`. It checks source rules-inspection permission before downtime and refuses removals or destination conflicts. Local sign-in timestamp advances and password-provider representation are accounted for.

Only after an operator has enabled backend maintenance, deployed deny-all source client rules and temporarily blocked the original source web API key with a website-referrer restriction, run `--check-pause`. This verifies live deployed rules, backend/source deployment identity and the Auth API-key block, then records a six-minute propagation/drain deadline locally. After that deadline, take distinct `auth-final.json` and `firestore-final.json` exports without replacing original files. `--apply --latest-auth auth-final.json --latest-firestore firestore-final.json` requires the matching pause marker and fresh export times, backs up the destination locally, journals exact inputs and copies guarded source deltas with Firestore version preconditions. Account overwrites are limited to reviewed source changes; login timestamps never move backwards. No source writes or automatic deletions occur. Keep maintenance active until target environment deployment and verification complete. Never publish the private backups, keys or cutover journals.

Push subscription metadata now includes Firebase project/app IDs so a project migration bypasses the normal seven-day refresh window. Already opted-in browsers rotate subscriptions when the public VAPID key changes and link their new token before removing the obsolete backend token. A concurrent opt-out cancels/cleans up an in-flight subscription. Notification permissions are never requested by background synchronization.


### Automatic practice-test import

`pdfs.js` is the only catalogue: every PDF with effective `type: "test"` is discovered automatically. A PDF's optional `type` overrides the subject default, so closed and written materials can share one subject. Written PDFs and extra materials are excluded. Add a material normally; no test-specific list or admin import is required. Students still choose the subject and question count. The most recently uploaded PDF (catalogue `addedAt`, rather than the year in its title) is selected by default. Students can choose a different PDF from the question-source selector. Only the selected PDF is fetched, with at most two downloads/extractions in flight across the app, so opening Tests does not download the entire library.

`scripts/test-bank.js` parses numbered questions, multiline bullet/check and lettered options, detached answer marks and explicit letter answer keys. `scripts/pdf-loader.js` also reads vector radio controls from exported PDFs, using the actual selected dot and preserving numeric answer text. A scored question must have readable text, distinct options and exactly one marked answer; the importer never assumes that option A is correct. Exact duplicates within the selected PDF are merged and retain their sources. Conflicting answer keys within that PDF are excluded; questions from different selected PDFs are never mixed. Image-based formulas/diagrams, scans without readable text and unmarked materials require additional preparation and are not guessed or sent to an AI/OCR service. The source list distinguishes failed downloads from files with no eligible questions.

Public parsed questions are cached in IndexedDB on the student's device for seven days, keyed by parser version, PDF URL and catalogue `addedAt`. Storage failures fall back to memory. A new PDF or parser revision gets a fresh entry; when replacing a PDF at the same URL, update its catalogue timestamp or allow the cache to expire. Failed downloads are retried when selecting the subject again; the retry control refreshes the selected PDF. Neither raw PDFs nor private account data are stored in this cache. No Firebase writes or additional serverless endpoint are required.

Parser and loading regression checks: `node --test tests/test-bank.test.cjs`.

#### Rust page layout for electronic tests

For browser quiz imports, PDF.js extracts text fragments and drawing operators. The optional Rust module orders the fragments by column and line and locates word gaps. Only coordinates, dimensions and UTF-16 lengths enter WASM. JavaScript reconstructs the text, recognizes radio and image markers and applies the existing scoring rules. Quiz cache keys and answer validation remain unchanged.

The site serves `scripts/pdf-layout.wasm` directly and includes it in the versioned offline shell. The reader, quiz importer and AI material context share one on-demand PDF.js download with a pinned integrity digest. Failed loads can be retried. The offline shell bundles PDF.js 3.11.174 and its worker from pdfjs-dist (Apache-2.0, see vendor/pdfjs-3.11.174/LICENSE). Uncached PDFs require internet access. Quiz extraction continues in JavaScript while the module loads, if it fails or if a page exceeds 16,384 nonempty fragments. No Rust installation is required to serve the site.

The written-exam API builds `ai-vercel/lib/pdf-layout.wasm` with the Rust `server` feature. It orders single-column pages and identifies question headings from font sizes, style IDs, numbers, pages and flags. Rust ranks styles by distinct numbers and pages and checks for nearby answer markers. The Vercel function retains the PDF text, reference answers, scoring and time limits. It uses JavaScript for heading detection when the module fails or a document exceeds 32,768 visible lines. The browser build omits this server code.

#### Search and visual effects

Material and Student Compass searches build separate indexes on first use. Rust narrows the candidates using three-character sequences. JavaScript checks every term against the normalized text to preserve exact results, input order and Azerbaijani spelling variants. During loading and on failure the browser checks all rows. The normalized Compass text is reused for subsequent queries.

Semester Defense uses a shared buffer for up to 460 visual particles. Rust advances their motion and removes expired particles. Three.js draws the survivors. The JavaScript path handles startup and unavailable WASM. The module has no access to player accounts, scoring or saved games.

#### Building and checking WASM

The economy simulator and aquarium use `scripts/simulation.wasm`. Rust computes trade quotes and settlements in integer currency units and generates the aquarium light texture. The browser keeps the controls, canvas, rendering and saved game state. JavaScript handles these computations if WebAssembly fails to load. The parity test covers every combination of week, product, port, quantity and sale price, and compares the full light texture. Run `python3 tools/check-economy.py` and `python3 tools/check-aquarium.py` with Chromium and Playwright to exercise both browser paths.

The on-demand `scripts/study.wasm` module handles GPA and target scores, forest growth and plant types, island unlocks, ring collisions, tower timing, and koi steering and mesh deformation. The host copies numeric outputs before the next synchronous call. Names, account identifiers, and saved results stay in the application. GPA batches above 2,048 rows and maps over 4,096 subjects use JavaScript. Run `python3 tools/check-study-kernel.py` to verify live WASM calls and the blocked-download fallback.

Install rustup and run the following from the repository root. The workspace in `tools/wasm` pins its compiler and WASM target. Include the generated browser modules, server binary and offline manifest in the change. CI compares rebuilt binaries with `tools/wasm/build.sh --check`.

```sh
tools/wasm/build.sh
(cd tools/wasm && cargo test --workspace --all-features --locked)
node tools/build-site.mjs
node --test tests/pdf-layout.test.cjs tests/pdf-radio.test.cjs tests/test-bank.test.cjs tests/written-layout.test.mjs tests/search-wasm.test.cjs tests/particles.test.cjs tests/simulation.test.mjs tests/study-kernel.test.mjs
```

To compare both paths locally, install Python Playwright and Chromium, then supply trusted local PDFs and the same PDF.js version used by the site. The benchmark routes requests to local files and checks the SHA-256 digest of the full text and parsed results on every run.

```sh
mkdir -p /tmp/unec-pdfjs
for name in pdf.min.js pdf.worker.min.js; do
  curl -fsSL "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/$name" -o "/tmp/unec-pdfjs/$name"
done
python3 tools/wasm/benchmark.py --pdfjs /tmp/unec-pdfjs --runs 3 --cpu 4 /path/to/quiz.pdf
```

The benchmark alternates modes in fresh pages with a mobile viewport. `--cpu 4` simulates a fourfold CPU slowdown. Compare median layout time with total decode, extraction and parse time, which excludes the PDF download and question cache. Heap growth is sampled at page boundaries using Chromium's JS heap estimate. WASM memory is reported separately. Main-thread tasks of at least 50 ms are a responsiveness indicator. Results vary by device and PDF.

### Unified material catalogue

Materials open at `#/materials` as one alphabetical subject list. Each subject (`#/subject/<name>`) includes all its PDFs, deduplicated by file, regardless of the historical storage course. `#/materials/all` provides the newest-first material list; extras and favourites are global. A PDF shared by several subjects appears once in the global list while remaining available under every relevant subject. The subject list indexes each major's curriculum once. It looks up semesters by canonical subject name first and falls back to course codes within each major. Material cards, details and public landing pages do not assign one course/semester to a PDF.

Course containers in `pdfs.js` remain historical compatibility metadata for existing ratings, chats and old links. They do not determine browsing or curricular placement. Existing `#/courses`, `#/m/<course>/<subject>/<file>` and `#/x/<course>/<file>` links remain supported; old rating document IDs and favourite keys are unchanged. New material links omit the course. The student's year and the major-specific semester schedule remain in their profile/curriculum.

Add new subjects under the neutral `data["Materiallar"].subjects` container in `pdfs.js`, and new extras under `extrasData["Materiallar"]`. A new entry needs its subject name, format, files and verified addition timestamps; it does not need a course or semester. Historical containers remain intact for compatibility.

### AI written practice (beta)

**Practice → Electronic Written** offers Midterm (3 questions / 30 points) and Semester
(5 questions / 50 points), with 20 minutes per question and a daily limit of
3 started exams on Student or 5 on active Student+ per signed-in user (Baku time). The newest written PDF is selected by default; users
can change the source. The server extracts numbered questions with reference
answers from the selected PDF, then Groq evaluates the student's own explanation
against that reference. Grading supports retries without starting another exam.
AI scores are formative, and unsupported/scanned or question-only PDFs cannot be
used as reference material.

The backend uses Node.js 24 and the pinned `unpdf` package. Install dependencies
with `npm ci --prefix ai-vercel`; run `node --test tests/*.test.cjs tests/*.test.mjs`.
See [service setup](ai-vercel/SERVICE-SETUP.md#ai-written-practice) for configuration,
provider quotas, private records and deployment details. After changing `pdfs.js`,
run `node tools/build-site.mjs` to refresh the trusted written-source list.

All practice now requires sign-in, and both multiple-choice and written outcomes
appear in Dashboard history. Under **Practice → Practice with my PDF**, each account
can import one private PDF per Baku day on Student or three on active Student+ (up to 3 MB each). The server imports marked
MCQs or written questions with reference answers. Original PDF bytes are not
retained, and private sources never enter the public material catalogue. Written
practice shares a daily limit of three exams on Student or five on active Student+. Unsupported files do not
consume a successful daily import. See service setup for retention and rules.

The navigation entry is now **Practice** (**Sınaq** in Azerbaijani). Closed and
written practice are titled **Elektron-Test tipli Sınaq** and **Elektron-Yazılı tipli sınaq** in Azerbaijani. They share card, allowance, subject/PDF selector, choice-button and start-button styles. Written practice offers Midterm (3 questions, 30 points) and Semester (5 questions, 50 points), with PDF requirements and AI grading information in an expandable section. Closed practice allows
5 started exams on Student or 10 on active Student+ per authenticated account per Baku calendar day, shared by public
and private PDF sources. Started/abandoned exams count; selecting or parsing a PDF
does not. Written exams (3 Student / 5 Student+) and private PDF imports (1 Student / 3 Student+) have separate daily quotas. Active Student+ is derived from redeemed codes on the server; upgrades and expiry preserve the day’s usage. Private PDFs occupy up to six alternating slots so later uploads do not invalidate earlier exams. The upgrade modal compares Student and Student+ limits, including AI questions and message length.

### Course-free catalogue editing

`pdfs.js` now contains one `data.Materiallar.subjects` catalogue in Azerbaijani
A–Z order and a separate `extrasData.Materiallar` A–Z list. PDF entries within
subjects are also sorted by name, then filename. Do not create course containers
or duplicate a PDF to place it in another year. Use the subject code/name and the
major's curriculum to determine its course placement. The browsing screen has
major and Year 1–4 selectors; PDF lists respect that selection. Addition dates
remain unchanged, and material lists retain their existing newest-first ordering.

`data/material-identities.js` freezes old rating, discussion and deep-link
identities. It is compatibility data, not a second editable catalogue; new files
need no legacy identity. Preserve it when editing materials. Run the material-date
sync and site build after changing the catalogue, and commit their outputs.

A PDF may set its own `code` and `type` when they differ from the subject default.
For example, a closed midterm PDF in a written subject sets `type: "test"`.
Keep the original Cloudflare filename. `data/material-import-20261114.json` records
the verified archive filenames, PDF hashes and whether each code came from the
PDF, a title/curriculum match or explicit owner confirmation.

If an unlabelled PDF's subject has different verified codes across majors, a
subject-level `codes` array can list them without asserting a single PDF code.
The material page labels these as curriculum codes. The source evidence and
remaining unmatched subjects are recorded in `data/material-metadata-review.json`
and `reports/material-metadata-review.md`.

Course browsing groups material subjects into Fall and Spring semesters from the
selected major’s curriculum. Exact subject names take precedence over reused
codes, so language levels do not get assigned to both semesters accidentally.
The four course controls use the site’s shared theme colours, display their
semester ranges, and preserve keyboard focus when changing course. Search keeps
the semester headings for groups containing matching subjects.

### Device study records and Arena sharing

* The second recommendation group uses shared curriculum semesters for a selected major. The unfiltered catalogue uses the general heading.
* Səhv dəftəri stores source references for wrong and blank answers from new public MCQ attempts in the private study collection. It does not import private uploads, written practice or aggregate result history. Retry reads the public question bank without reserving a new graded test, submitting a score or awarding XP. Review dates use Baku time, with 1, 3 and 7 day intervals. New graded attempts continue to use the existing server quota.
* Publish the ai-vercel API together with the frontend. Arena records default to private. A signed-in player can enable or disable nickname sharing for all boards in the records panel. The API updates board visibility atomically, excludes legacy handles from responses and preserves scores. No database migration is required.
* The mobile catalogue is generated from the same verified plans as the site. Use the Android repository's tools/sync-curriculum.py after regenerating data/mobile-catalog.json.

### Timetable and exam preparation

In **Timer & Exam** (`#/timer`), choose a major and semester to get subject suggestions. Add one-off, weekly or fortnightly classes in Baku time. Editing one date creates an exception and a separate class. The timetable warns before saving overlaps and links successive campuses to Compass.

Choose **Study plan** on a countdown to set exam time, duration and resource subject. Allocate time to reading, practice and mistake review, then add available days with start times and minutes. Completed blocks stay fixed when redistributing missed time. Exam names and dates use existing study synchronization. Timetable entries sync for signed-in accounts. Preparation settings and reminder preferences remain local to each account or guest on this device.

Calendar export downloads a snapshot with stable exam IDs and optional 24-hour and 1-hour alarms. Remove previous imports before reimporting when dates change. Browser notifications require explicit permission and an open site. Suspended tabs may miss reminders. Calendar support depends on the importing app.


### Study tools

Under Functions, open Bookmarks, Flashcards or Offline library. In the reader choose Bookmarks to save the current page with a title and optional note. A note or an answered mistake review can prefill a new card. Show the answer and mark progress to schedule reviews in 1, 3 and 7 days using Baku dates. Individual cards are available for practice between reviews.

Signed-in notes, cards, lessons and public mistake references use the private study journal and the Vercel study API. Deploy both together. Legacy timetable and mistake records migrate per UID. Guest records remain local. Account export and deletion include the study collection. Each new list accepts up to 500 rows and the shared document has an 800 KB application limit.

Save offline on a public material stores the PDF in IndexedDB for this browser, accessible to all its users. Remove copies individually in Offline library. Clearing site storage or browser storage eviction can remove downloads. An update replaces the old file after download. Private uploads are excluded. Run `python3 tools/check-study-desk.py` with Playwright and Chromium to test offline reload and the full reader-to-card flow.
