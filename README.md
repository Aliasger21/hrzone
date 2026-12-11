# HR Zone - Coaching Institute Website

Computer classes for school going students (Indian curriculum). White and orange theme.

**Stack:** React (Vite) · Node.js + Express · MongoDB (works with MongoDB Compass)

## What is inside

| Area | What it does |
|---|---|
| **Home page** | Fully dynamic: headline, announcement, about, highlight cards and contact details come from the database (edited by the Super Admin). Courses are listed from the database with full syllabus pages. |
| **Student portal** | Register / login, enrol in courses, read-only attendance, complete course plan with progress, progress-based tests, results history. |
| **Staff panel** | Login with a staff account. Staff see **only** the tools their role allows. |
| **Virtual Lab** | Students and staff use one in-browser editor for C, C++, JavaScript, MySQL and React JSX preview. C/C++ compile on the server, JavaScript runs on Node.js, MySQL runs in a disposable per-run database, and React renders in an isolated browser preview. Programs can be saved to a personal library. |
| **Live classes** | Teachers host with camera, microphone and screen share. Students can also turn on their own camera and microphone; the teacher sees student media. Everyone can chat and raise a hand. |
| **Payments** | Paid courses use a no-gateway UPI flow: students pay the institute UPI ID, submit the UTR, and an authorised reviewer approves or rejects it. Enrolment stays locked until approval. |
| **Super Admin** | Creates roles with any mix of permissions, creates staff accounts and assigns roles, edits courses, tests, website content and UPI payment details. |

### Roles and permissions
- There is **no default staff role**. A new staff account has no role and no access until the Super Admin assigns one.
- Permissions the Super Admin can combine into custom roles: mark attendance, view attendance reports, view/manage students, manage courses, update student progress, manage assessments, view test results, view payment records, review UPI payments, and manually authorise paid enrolment.
- Attendance can only be written by staff holding **Mark attendance** or by the Super Admin. Students can only read their own.

### Progress based assessments
- The admin/staff builds the course plan (modules and topics). Staff with **Update student progress** tick off completed topics.
- A test can be tied to a module (or the whole course) and **unlock only after the student reaches X% progress**.
- Tests are auto-graded, timed, and show a full answer review. Correct answers are never sent to the browser before submitting.

## Setup (about 5 minutes)

You need **Node.js 18+** and **MongoDB** running locally (MongoDB Community Server + Compass).

### 1. Backend
```bash
cd server
npm install
cp .env.example .env  # then edit the values
npm run dev        # or: npm start
```
It connects to `mongodb://127.0.0.1:27017/hrzone` (open this same address in MongoDB Compass to see the data). On first start it automatically creates:
- the Super Admin account
- the home page content
- 7 sample courses and 6 sample practice assessments (turn off with `SEED_SAMPLE_DATA=false`)

### 2. Frontend
```bash
cd client
npm install
npm run dev
```
Open **http://localhost:5173**

### Default Super Admin login
Go to **Staff Login** (`/staff-login`):

- Email: `admin@hrzone.com`
- Password: `Admin@12345`

Change these in `server/.env` **before the first start**, and change `JWT_SECRET` to a long random string.

## Typical first steps
1. Log in as Super Admin -> **Roles & Permissions** -> create e.g. "Attendance Teacher" with *Mark attendance* + *View students*.
2. **Staff Accounts** -> add a teacher and choose that role (or leave "No role").
3. Students register themselves from the public site and enrol in a course (or staff with *Manage students* can enrol them).
4. The teacher logs in at **Staff Login** and uses Attendance / Progress.
5. **Website Content** lets the admin change the home page text without touching code.

## Project structure
```
hr-zone/
├── server/                Express API
│   ├── server.js          entry point
│   ├── seed.js            super admin + sample data
│   ├── config/permissions.js   list of assignable permissions
│   ├── middleware/auth.js      JWT + permission checks
│   ├── models/            User, Role, Course, Attendance, Progress, Assessment, Submission, SiteSetting
│   └── routes/            auth, roles, users, courses, attendance, progress, assessments, site
└── client/                React app (Vite)
    └── src/
        ├── App.jsx, api.js, AuthContext.jsx, styles.css
        ├── components/    Layouts (navbar, dashboards, route guards), ui helpers
        └── pages/         public/, student/, panel/ (staff + admin)
```

## Adding a new permission later
1. Add it to `server/config/permissions.js`.
2. Protect the route with `requirePerm('your.permission')`.
3. Show the page in `client/src/components/Layouts.jsx` and `App.jsx` using `can('your.permission')` / `<Need>`.
It then appears automatically in the role editor.

## Production
```bash
cd client && npm run build
cd ../server && npm start     # serves the built React app and the API from one port
```
Set `CLIENT_URL` and a strong `JWT_SECRET`, and use a hosted MongoDB (e.g. Atlas) by changing `MONGO_URI`.

## Notes
- Late arrivals count as attended in the attendance percentage.
- Test timers run in the browser. A student can retake a test, and every attempt is stored.
- Deleting a course removes its attendance, progress and tests.


---

# What is new in version 2

## Look and feel
- The stylesheet was rewritten: fixed card spacing and alignment, consistent grids, a proper mobile menu and a cleaner dashboard.
- Animations: typing code window on the home page, scroll reveal, count-up numbers, animated course roadmap, floating shapes, shine on buttons, animated progress bars, page transitions and a live indicator in the sidebar. Everything respects the device "reduce motion" setting.
- New home page sections: Platform, Virtual Lab, Live Classes, and a five step learning journey.

## Virtual Lab (C, C++, JavaScript, MySQL and React)

Open **Virtual Lab** from the student or staff sidebar. Press **Ctrl + Enter** (or Run code) for server-side languages. React uses the live browser preview.

### Server runtimes
Install runtimes on the same machine that runs the Node server:
- **C:** GCC (`gcc --version`)
- **C++:** G++ (`g++ --version`)
- **JavaScript:** Node.js 18+ (`node --version`)
- **MySQL:** needs the MySQL **client** (`mysql --version` must work) and a running MySQL **server**, plus a restricted lab account:
  1. Run `mysql -u root -p < server/scripts/setup-mysql.sql` once (change the password inside it first). It creates `hrzone_lab`, which can only touch throw-away databases named `hrz_lab_%`.
  2. Copy `server/.env.example` to `server/.env` and set `MYSQL_USER=hrzone_lab` and the same `MYSQL_PASSWORD`. (`MYSQL_DATABASE` is no longer used.)
  3. If `mysql` is not on the PATH (common on Windows), set `MYSQL_PATH` to its full path, e.g. `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe`.
  4. Restart the server and open **Virtual Lab > MySQL**. If something is wrong, the page now tells you exactly what (client missing, account not configured, wrong password, server not running) and has a **Check again** button.
  Each run uses its own temporary database, which is dropped afterwards, so tables do not persist between runs.
- **React:** JSX is transformed in the browser preview using React and Babel Standalone from public CDNs. The preview needs an internet connection. It does not run a full Vite/npm project or install arbitrary packages.

On Ubuntu/Debian, install C/C++/Node with `sudo apt install build-essential nodejs npm`; install MySQL Server separately. On Windows, install GCC/G++ through MSYS2, Node.js and MySQL Community Server. Make sure executables are on the server process PATH, or set `GCC_PATH`, `GPP_PATH`, `JS_RUNTIME_PATH` and `MYSQL_PATH` in `.env`.

Optional settings: `LAB_RUN_TIMEOUT_MS` (default 5 seconds), `LAB_MAX_PARALLEL` (default 3), `GCC_PATH`, `GPP_PATH`, `JS_RUNTIME_PATH`, `MYSQL_PATH`, `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`.

**Important safety note:** classroom execution limits are not a hardened sandbox. Never expose this runner directly to the public internet with valuable data or privileged credentials. For public deployment, run every execution in an isolated container or use a dedicated code-execution service such as Judge0. Use a restricted MySQL lab account, never a production database account.

## UPI payment setup and troubleshooting

This project uses manual UPI verification, not an automatic payment gateway.

1. Sign in as Super Admin and open **Panel → Website Content**.
2. Under **UPI payment details**, enter the institute's official UPI ID and payee name, then save.
3. Open **Panel → Courses** and confirm each paid course has `isFree` disabled and a fee of at least ₹1.
4. Give the appropriate trusted staff role the `payments.view` and `payments.review` permissions.
5. A student opens a paid course, starts the UPI flow, pays the exact amount, and submits the UTR.
6. An authorised reviewer checks the bank/UPI statement before approving. Approval then enables enrolment.

Common messages:
- **UPI payment is not configured yet**: the UPI ID is missing or does not match the expected `name@provider` format in Website Content.
- **Course does not have a valid paid fee**: set a fee of at least ₹1 or explicitly mark the course as free.
- **Waiting for verification**: this is expected after UTR submission; access remains locked until an authorised reviewer approves it.
- **Payment already approved**: the student should already have access after the course access data refreshes.

Never approve a UTR based only on the student's claim or screenshot. Match the transaction and amount against the institute's own bank/UPI statement. HR Zone does not collect UPI PINs, OTPs or banking passwords.

## Live classes
1. Super Admin: **Roles & Permissions** -> tick the new **Host live classes** permission on a role (existing roles do not have it until you tick it). The Super Admin can always host.
2. Teacher: **Live Classes** -> **Schedule a class** (pick a course, or leave it open to all students) -> press **Go live**, allow camera and microphone.
3. Students: **Live Classes** (a red dot in the sidebar shows when a class is live) -> **Join now**. Allow camera and microphone when the browser prompts. Students have their own Mic on/off and Camera on/off controls; the teacher can see and hear students who enable them. Students may still join in listen-only mode.

Inside the class: teacher camera, microphone and screen share; student camera and microphone; chat, raise hand, people list, and a join log (**Who joined**). The teacher sees student video/audio tiles. Students see the teacher and their own preview, but not other students yet. The join log is not the official attendance; attendance is still marked only by authorised staff.

How it works: video goes directly between browsers (WebRTC) and the Node server only passes the connection messages through Socket.IO, so no extra service is needed. Good to know:
- Camera and screen sharing work on `http://localhost` and on **https** sites only. When you deploy, use https.
- The teacher sends a separate stream to each student, so keep class groups modest; performance depends heavily on the teacher device and upload bandwidth. For larger classes, use a media server (SFU) such as LiveKit or Jitsi.
- Some school or mobile networks block direct connections. If a student sees "Connecting…" forever, add a TURN server in `server/.env` (`TURN_URL`, `TURN_USERNAME`, `TURN_PASSWORD`).

## Upgrading from version 1
Copy the new `server` and `client` folders over the old ones, then run `npm install` again in both (new packages: socket.io, socket.io-client, CodeMirror). Your database is untouched; new collections are created automatically.

## Ideas for the next step
Lab exercises set by the teacher and auto checked against expected output, Python and Java in the lab, class recordings, a shared whiteboard, and importing the live class join list into attendance.


## Indian school curriculum and sample assessments

The sample catalogue now includes broad school-level pathways plus CBSE subject-labelled courses based on the official 2026-27 curriculum:
- CBSE Information Technology (402), Classes 9–10
- CBSE Computer Science (083), Classes 11–12
- CBSE Informatics Practices (065), Classes 11–12
- Junior computer literacy, middle-school foundations and Python introduction

Each sample course includes modules and teachable topics. Sample MCQ practice assessments are seeded for selected modules and appear in the existing assessment area. The existing assessment manager can be used to add, edit and publish institute-specific tests, with progress-based unlock thresholds.

**Curriculum note:** The three CBSE pathways above are structured against the official 2026-27 subject documents linked below. Other sample courses are broad computer-skills pathways, not certified board-specific syllabi. CISCE/ICSE and Gujarat State Board content should be checked against each student's current school syllabus before being used for exam preparation. The Super Admin can tailor modules/topics in Courses.

Official references:
- [CBSE Curriculum 2026-27](https://cbseacademic.nic.in/curriculum_2027.html)
- [CBSE Information Technology (402), Class IX, 2026-27](https://cbseacademic.nic.in/web_material/Curriculum27/sec/402-IT-IX.pdf)
- [CBSE Information Technology (402), Class X, 2026-27](https://cbseacademic.nic.in/web_material/Curriculum27/Sec/402-IT-X.pdf)
- [CBSE Computer Science (083), Classes XI-XII, 2026-27](https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Computer_Science_SecP2_2026-27.pdf)
- [CBSE Informatics Practices (065), Classes XI-XII, 2026-27](https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Informatics_Practices_SecP2_2026-27.pdf)


# Version 4: payments, security and AI assistant

## UPI payments without a payment gateway
No Razorpay, Stripe or other gateway account is required. In Super Admin > Website Content, set the institute's **UPI ID**, payee name and student instructions. In Super Admin > Courses, courses are **paid by default**: set a positive numeric **Online fee (INR)** to configure the payment wall. To permit instant enrolment, an administrator must explicitly tick **This is a free course**. A missing/zero fee no longer silently turns a course into a free course; a published paid course must have a fee of at least ₹1. Older student enrolment records without an approved payment no longer unlock course content, but students can still open the payment flow and complete enrolment properly. Students sign in, open a paid course, pay the exact amount using any UPI app, then submit the UPI UTR. Their course remains locked while the request is `pending_review`. A Super Admin or a staff member with **Approve or reject UPI payments** must compare the UTR and amount with the institute's bank/UPI statement before approving it. Approval creates the enrolment and unlocks progress, assessments and course-specific live classes. Rejection leaves the course locked and shows the reason. The separate **Manually authorise paid enrolment** permission is an audited override; do not give it to ordinary teachers. Students can track status under My Payments.

**Important limitation:** this is manual UPI reconciliation, not an automatic payment gateway. The website cannot independently confirm money reached the bank. Do not approve based only on a screenshot or the student's claim; verify the transaction in the institute's own bank/UPI account. Never ask students for UPI PINs or OTPs.

## AI assistant
The floating public-site HR Zone Assistant uses the live published course catalogue as context. For a zero-per-token-cost local setup, install Ollama on the same computer/server as the Node backend, run `ollama list` to see your downloaded model names, then set `AI_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://127.0.0.1:11434` and `OLLAMA_MODEL=` to one exact name from that list in `server/.env`. The example file uses `qwen2.5:3b`; change it if you installed a Llama model with another name. Set `AI_TIMEOUT_MS=180000` for slower local computers. Restart the Node backend after editing `.env`. Open `/api/chat/status` in a browser to check whether the backend can reach Ollama and whether the configured model exists. The chatbot now displays this connection status and reports Ollama errors instead of silently replacing them with an FAQ answer. The limited FAQ is used only when `AI_PROVIDER=faq` is explicitly selected. Alternatively set `OPENAI_API_KEY` and `AI_PROVIDER=openai` for a hosted model, which may incur usage charges. Never put provider secrets in frontend variables.

## Security
Security headers, an explicit CORS allowlist, JSON body size limit, MongoDB query-key sanitisation and route-specific in-process rate limiting are enabled. Use a 32+ character random JWT secret, rotate default admin credentials, keep `.env` private, deploy behind HTTPS, secure MongoDB access and back up the database. The simple rate limiter is process-local and is not a substitute for a shared rate-limit store at scale. Before public launch, obtain a security review/penetration test, add CAPTCHA to registration, audit logging and isolate the virtual lab runner in containers. The current lab runner should not be exposed to untrusted public traffic without that isolation.


# Version 5: no-gateway UPI, payment wall and student media

- Removed the Razorpay checkout SDK, routes, keys and webhook endpoint.
- Added institute UPI details to Super Admin > Website Content.
- Added payment requests, unique UTR submission, student payment history, admin approve/reject review and an auditable paid-enrolment override permission.
- Paid-course access is checked by the server, not just hidden in the page. A pending UTR does not enrol a student. Courses are paid by default; instant self-enrolment requires an explicit admin-set `isFree: true`. A missing/zero fee is treated as a configuration error, never as a free course.
- Students can allow and publish their own camera and microphone in live classes. The teacher sees and hears participating students; students still view the teacher's live stream and their own local preview. This is a teacher-centred WebRTC room, not a full all-to-all gallery of every student.
- Removed reliance on security packages that were not present in the original lockfile; small dependency-free security middleware is included. Its rate limits are in-memory per server process.

## Deployment options

### Recommended: Netlify frontend + Render backend + MongoDB Atlas

1. Push the project to a GitHub repository.
2. Create a MongoDB Atlas database and copy its connection string. Add the deployed backend's network access as required by Atlas. MongoDB Compass is a database viewer/client; it is not the public database server. Atlas's free cluster is limited (currently 512 MB storage), so treat it as a demo/small-project database, not a production plan.
3. Deploy the `server` folder as a Render **Web Service**. The included `render.yaml` is a starting blueprint. Set `MONGO_URI`, `CLIENT_URL` (your exact Netlify site URL), `SUPER_ADMIN_EMAIL` and a strong `SUPER_ADMIN_PASSWORD`. Keep the generated `JWT_SECRET` secret. The backend must remain a normal Node service because Socket.IO handles live-class signalling.
4. Deploy the `client` folder to Netlify. The included `netlify.toml` builds the Vite app and supplies the SPA fallback. Set `VITE_API_URL` to `https://YOUR-RENDER-SERVICE.onrender.com/api` and `VITE_SOCKET_URL` to `https://YOUR-RENDER-SERVICE.onrender.com` in Netlify's environment variables, then redeploy.
5. In Render, set `CLIENT_URL` to the Netlify origin (no `/api` path). If using a custom domain, use the final HTTPS domain here.
6. Set the institute UPI ID in Website Content after logging in as Super Admin. Do not publish the site with the sample admin credentials.

You can also deploy the complete application on a single Node web service if you prefer not to use Netlify: build `client` (`npm ci` then `npm run build` inside `client`), install `server` (`npm ci` inside `server`), and start the server with `npm start` inside `server`. The Express server serves `client/dist` automatically when that folder exists.

**Hosting trade-offs:** The included Netlify configuration deploys the React/Vite frontend only. Netlify also has server deployments, but this existing Express + Socket.IO backend is simplest to run as a normal Node Web Service on Render. Render supports WebSockets, but its free web services spin down after 15 minutes without inbound HTTP traffic or WebSocket messages and can take about a minute to wake. Treat that as a project-demo setup, not dependable hosting for scheduled lessons; use an always-on backend for real classes. See [Render free instance limits](https://render.com/docs/free), [Render Web Services](https://render.com/docs/web-services), [Render WebSockets](https://render.com/docs/websocket), and [Netlify server options](https://docs.netlify.com/build/server/).

### AI chatbot after deployment

The chatbot interface works when hosted, but local Ollama must run on infrastructure reachable by the Node backend. After moving the backend to Render, `127.0.0.1` means the Render machine, not your laptop. To keep model-generated answers in the deployed app, run an AI model on infrastructure reachable by the backend or configure a hosted provider using server-side environment variables (for example `AI_PROVIDER=openai` and `OPENAI_API_KEY`). Hosted model usage may cost money. The default configuration is Ollama; when it is unavailable, the chatbot now displays a connection/model error instead of silently pretending an FAQ answer came from AI. Set `AI_PROVIDER=faq` only when you intentionally want the limited deterministic FAQ mode.

### Live class requirements

Camera, microphone and screen capture require HTTPS (or localhost while developing). Render supports the Socket.IO/WebSocket signalling connection. WebRTC media itself travels browser-to-browser. Some mobile or school networks need a TURN relay; configure `TURN_URL`, `TURN_USERNAME` and `TURN_PASSWORD` in the backend environment using a TURN provider you control or trust. The Render blueprint includes these optional variables; without TURN, a subset of restrictive networks may fail to establish video/audio. The teacher's upload connection fans out to students, so keep class sizes modest. Student camera/microphone streams go to the teacher; students do not yet see each other's video tiles. For larger classes or a full participant gallery, use a dedicated SFU such as LiveKit or Jitsi and review its hosting/privacy costs.

**Virtual Lab deployment warning:** the current C/C++/MySQL runner assumes runtimes are installed on the backend host and is not a hardened code sandbox. Do not expose it to public internet users until execution is isolated in containers with strict CPU, memory, filesystem, network and time limits. The default Render Node service does not automatically install all lab runtimes.


# Version 6: strict paid-by-default enrolment

- Fixed the instant-enrolment bypass: `feeAmount: 0` or a missing fee no longer makes a course free.
- Added an explicit **This is a free course** setting. Courses are paid unless the Super Admin deliberately enables that setting.
- Published paid courses must have a numeric fee of at least ₹1. The API rejects a published paid course with an unset fee.
- Student self-enrolment is accepted only for explicitly free courses or after a verified payment exists. UPI requests can still be created for students whose old database records contain an unpaid legacy enrolment.
- Progress, assessments, attendance, results and course-specific live-class lists use the same paid/free access rule. Missing/zero pricing fails closed.
- The Students management screen warns before a staff member manually authorises a paid-course override.
- Existing courses must be reviewed once in Super Admin > Courses: set the actual numeric fee, or tick **This is a free course**. Existing old membership entries without an approved payment do not grant access.

**Quick check:** Create/edit one paid course with a fee (for example ₹100), register a fresh student, and open the course. The student should see **Payment required to unlock this course**. The `/courses/:id/enroll` endpoint should return HTTP 402 before a verified payment exists. A submitted UTR remains pending until an authorised reviewer approves it.


# Version 7: review, fixes and a faster assistant

## Fixed
- **JavaScript in the lab rejected every program containing the word `function`** (and `import`, `global`, ...). JavaScript now runs in an isolated V8 context (no `require`, `process`, files, network or `eval`) with `console.log`, `input()` for reading lines, and timers. See `server/utils/jsSandbox.js`.
- **The C starter program printed a literal `\n`** instead of a new line.
- **MySQL**: the lab reported "available" whenever the `mysql` program existed, even with no account or no server, then failed with a generic message. It now checks a real connection and explains the exact problem. The setup SQL script and `.env.example` were missing from the package and are included. `MYSQL_DATABASE` is no longer required.
- **MySQL safety**: the `mysql` client can run shell commands from piped input (for example `\! ls`). The runner now starts the client with `--binary-mode`, blocks client commands, executable comments, `CREATE/DROP SCHEMA`, `SLEEP` and system databases, and no longer rejects harmless words inside strings or comments.
- C/C++: a student's own function named `remove()` is no longer blocked (only deleting a file by name is). Programs now also get a memory limit on Linux/macOS, and crashes explain themselves ("Segmentation fault: ...").
- Language status is checked live (and cached for 30 s) instead of once at server start, and no longer blocks the server while checking.
- Switching language in the lab asks before discarding unsaved code.
- UI: spacing under the lab toolbar, decorative symbols no longer sit on the headline on phones, chat list auto-scrolls, home page wording now says "Virtual Coding Lab" (C, C++, JavaScript, MySQL, React).

## Faster AI assistant
- The prompt is about **80% smaller** (measured on the sample courses: ~2,400 to ~425 tokens): one line per course, and the full syllabus only for the 1-2 courses the question is about.
- Answers **stream** word by word (new `/api/chat/stream`), with a Stop button and typing indicator. Closing the chat cancels the model.
- The model stays loaded (`OLLAMA_KEEP_ALIVE=30m`) and is **warmed up when the server starts**.
- Short answers by default (`AI_MAX_TOKENS`), smaller context (`AI_NUM_CTX`), repeated public questions are answered instantly from a 10 minute cache, and the course data is cached for a minute.
- Follow-up questions now work (the last few turns are sent).
- For the biggest speed-up on a CPU-only computer, set `OLLAMA_MODEL=qwen2.5:1.5b` (run `ollama pull qwen2.5:1.5b` first).

---

# HR Zone 3.0 Enhancements

## Virtual Lab: Python 3, Java & Hardening
- Added **Python 3** (`python -I -B`) and **Java** (`javac` + `java -Xmx128m`) alongside C, C++, JavaScript, MySQL, and React JSX preview.
- Configure custom paths if not on PATH via `PYTHON_PATH`, `JAVA_PATH`, and `JAVAC_PATH` in `server/.env`.
- In production (`NODE_ENV=production`), server-side execution is disabled by default unless `LAB_PUBLIC_ENABLED=true` is set inside an isolated container.
- React JSX preview now uses debounced `Babel.transform` inside a sandboxed iframe with clean error reporting.

## Coding Assignments
- Dedicated programming assignment system (`/panel/coding` for staff with `assessments.manage`, `/student/coding` for students) with language selection, examples, hidden test cases, deadlines, server-side evaluation, and teacher feedback.

## Live Class, Analytics & AI Tutor 2.0
- Live classes now include a Socket.IO **Collaborative Whiteboard**, host participant controls (lower hand / remove participant), and exportable session join reports + attendance import.
- Student dashboard surfaces real XP, streaks, badges, weak-topic revision alerts, assessment trends, coding assignment stats, module study resources, bookmarks, and 100% completion certificates.
- AI Tutor supports **Ask / Explain / Hint / Quiz me / Revise** modes, **Simple / Exam** depth, and one-click **"Ask AI Tutor why"** on incorrect MCQ answers.

## Testing
```bash
# Client production build
cd client && npm run build

# Backend syntax check
cd server && node --check server.js
```
