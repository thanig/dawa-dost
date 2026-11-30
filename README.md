# DawaDost · दवादोस्त

A multilingual, voice-first medicine companion (hackathon prototype). A chemist, doctor or caregiver
verifies a patient's prescription once; the patient then asks about their medicines by voice — by name,
nickname, purpose or appearance ("red strip wali sugar ki goli kab leni hai?") — and hears answers built
**only from the verified record**.

Live demo: https://dawa-dost-two.vercel.app (open on a phone; tap **Start DawaDost** first).

## Safety model (what the code guarantees)

- Only `verified` medicines reach the interpreter, the reply builder and the reminder scheduler.
- The LLM only **classifies and matches**. Every dose/timing sentence is composed from record fields by
  fixed Hindi/English templates (`src/conversation/replyBuilder.ts`). LLM explanations containing digits are rejected.
- A medicine is never identified by colour/shape alone — appearance-only matches always ask to clarify.
- Emergency phrases (Hindi Devanagari, romanised, English) are checked **before** any LLM call →
  full-screen panel with **Call 108**; caregiver SMS on yes / unclear / 10 s of silence. Nothing auto-dials.
- Side effects, missed doses, stopping/changing a medicine → "ask your doctor or chemist" + Call chemist.
- Prescription fields the extractor couldn't read are flagged red and block verification.

## Run with Docker (one command)

```bash
docker compose up --build      # then open http://localhost:3000
```

No keys and no `.env` are needed: every provider runs in mock mode. To try real providers, copy
`.env.example` to `.env` and fill it in before `docker compose up` (Compose reads it automatically).
The image builds the app and serves it, plus the `/api` functions, from one small Node server
(`server/index.ts`) on port 3000.

## Setup

```bash
npm install
npm run dev        # http://localhost:5173 — fully working in mock mode, no keys needed
npm test           # Vitest: interpreter, state machine, reply builder, chemist flow, API guards
npm run build      # typecheck + production build
```

`npm run dev` also serves the `/api/*` functions (a small Vite middleware), reading keys from a local `.env`.

## Environment variables

Copy `.env.example` to `.env` (never commit it). On Vercel: `npx vercel env add <NAME> production`.

| Variable | Values | Notes |
|---|---|---|
| `STT_PROVIDER` | `mock` \| `wispr` | + `WISPR_API_KEY` |
| `LLM_PROVIDER` | `mock` \| `anthropic` \| `openai` \| `gemini` | + the matching `*_API_KEY` |
| `ANTHROPIC_MODEL` | default `claude-opus-5-5` | optional override |
| `OPENAI_MODEL`, `GEMINI_MODEL` | defaults `gpt-5-mini`, `gemini-2.5-flash` | optional overrides; check current model names |
| `SMS_PROVIDER` | `mock` \| `twilio` | + `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` |
| `DEMO_CAREGIVER_PHONE`, `DEMO_CHEMIST_PHONE` | E.164, e.g. `+9198…` | the only numbers `/api/sms` will message |

A provider counts as live only when its key is set; otherwise it stays mock. Keys are read only by the
serverless functions in `/api` and never reach the browser.

## Mock mode

Everything runs end-to-end without keys:

- **Mock STT** — the microphone is never opened (so screen recorders keep it); the text comes from the
  "Mock mic" picker under the mic (scripted utterances 1–11 + follow-ups) or the Demo controls.
- **Mock LLM** — a deterministic rule-based interpreter (`src/conversation/mockInterpret.ts`) that handles
  Devanagari, romanised Hindi and English. It is also the automatic **fallback** whenever a real provider
  fails (an "Offline mode" chip appears).
- **Mock SMS** — messages appear in the Demo controls' SMS log (Twilio sends are mirrored there too).

**Demo controls**: tap the DawaDost logo 5 times, or open `/demo`. Demo clock (jump to 08:30 / 14:00 /
20:30, +15 min), trigger next reminder, mock STT / mock LLM toggles, reset demo data, SMS log.

## Deployment

```bash
npx vercel login
npx vercel deploy --prod
```

Vite builds the static app; each file in `/api` becomes a Node serverless function.

## Demo script (≈3 minutes)

1. **Chemist** tab → *Use sample prescription* → four cards appear **Unverified**; Pantoprazole's food
   field is red. Open its voice note → Record → *Show what this changes* (food highlighted) → Apply →
   name "Ramesh" → **Verify as Chemist** → "Verified by Chemist Ramesh".
2. **Patient** → "Red strip wali goli kab leni hai?" → two red-strip medicines shown → "Doosri wali" →
   dose answer → **Chemist's recording**.
3. "When should I take my cholesterol tablet?" → English confirmation → "Yes" → English answer.
4. Demo controls → **Jump to 20:30** → spoken reminder → say "le li" → status **Taken**.
5. "Kya main sugar wali goli band kar sakti hoon?" → refer to doctor/chemist + Call chemist.
6. "Seene mein dard ho raha hai" → red emergency panel with **108** → no reply → caregiver SMS arrives in the log.

## Project layout

```
shared/            types + Zod schemas used by browser and API
src/conversation/  emergency net, normaliser/lexicon, rule-based interpreter, state machine, reply templates
src/domain/        schedule, seed data, chemist-flow helpers
src/store/         Zustand store (IndexedDB), conversation glue, reminders, emergency flow
src/providers/     STT / LLM / TTS / SMS adapters (mock + remote) with automatic fallback
src/audio/         MediaRecorder + waveform, 16 kHz WAV conversion for Wispr
api/               Vercel functions: config, llm, transcribe, warmup, sms
server/            production server for Docker (serves dist/ + /api on port 3000)
```

See `PROGRESS.md` for status and known issues.
