# Dax AI (gen 3) — simple AI chat powered by Gemini

No login, no sign-up, no guest screen and no message limit. It uses Google Search to check current facts, and it has no photo abilities.

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env` and add your `GEMINI_API_KEY`.
3. Run `npm install`, then `npm start`, and open `http://localhost:3000`.

## Deploy (Render)
Set `GEMINI_API_KEY` in the host's Environment page. Optional: `GEMINI_MODEL`, `GEMINI_GROUNDING`.
You no longer need `SESSION_SECRET`.

## Notes
- Chats are saved in each person's own browser.
- Anyone with your link can use your Gemini key. Only share it with people you trust.
- Google's free tier has its own limits. If they're hit, the app shows a "try again in a few minutes" message.
