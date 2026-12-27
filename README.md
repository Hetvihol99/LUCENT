# Lucent

Lucent is a Vite and React personal finance app with a server-side Express API for Gemini AI.

## Local development

Requirements: Node.js 22.12 or newer and npm.

```sh
npm install
cp .env.example .env
```

Set `GEMINI_API_KEY` in `.env` to your Google Gemini API key. Keep `.env` private; it is ignored by Git. Then run:

```sh
npm run dev
```

The app is served at `http://localhost:3000`. The API health check is `http://localhost:3000/api/health`.

## Production build

```sh
npm run build
```

Vercel serves the Vite build from `dist` and routes `/api/*` to the Express function in `api/[...path].ts`. Set `GEMINI_API_KEY` in the Vercel project's Environment Variables for the Production environment, then redeploy. `GEMINI_MODEL` is optional and defaults to `gemini-3.8-flash`.
