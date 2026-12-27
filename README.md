# FamCare

FamCare is a family-focused food intelligence and nutrition assistant. It helps households review packaged foods and meals against family members' dietary profiles, manage grocery choices, and track household food spending.

## Features

- Create family groups and individual profiles with dietary preferences, allergies, and health conditions.
- Analyze food and product nutrition for one or multiple family members, with AI-assisted insights and deterministic nutrition rules.
- Find packaged foods by barcode or product search using Open Food Facts; search Indian food data using the included IFCT 2017 dataset.
- Scan nutrition labels with OCR, then review extracted information before analysis.
- Compare products, discover alternatives, and view food and nutrition summaries.
- Use voice input for grocery lists and manage purchase history, monthly budgets, and spending trends.
- Sign in with email verification and password-reset flows.

## Technology

- React 19, TypeScript, Vite, Tailwind CSS 4, and Chart.js
- Node.js, Express, and TypeScript API
- MongoDB with Mongoose, with a local JSON-store fallback for development
- Google Gemini API for AI-assisted analysis, label OCR, and voice transcription
- Open Food Facts product data, ZXing barcode scanning, and curated Indian food datasets

## Requirements

- Node.js 22.12 or newer
- npm
- A Google Gemini API key for Gemini-powered features
- MongoDB for persistent production/serverless deployments (optional for local development)

## Run locally

1. Clone the repository and enter its directory:

   ```sh
   git clone https://github.com/anandpu2006-gif/project-famcare.git
   cd project-famcare
   ```

2. Install the locked dependencies:

   ```sh
   npm ci
   ```

3. Create a local environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

   On macOS or Linux, use `cp .env.example .env`. Edit `.env` and set `GEMINI_API_KEY` to enable Gemini-powered features. Never commit `.env` or put server credentials in client-side variables such as `VITE_*`.

   Local development can run without MongoDB; FamCare then stores data in `.nutritrack-local-db.json` in the project directory. That file may contain account and family information and is excluded from Git.

4. Start the app:

   ```sh
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

## Environment variables

See `.env.example` for the complete template. Common settings:

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Enables Gemini-backed food analysis, OCR, and voice features. |
| `MONGODB_URI` | Optional MongoDB connection string. Required for production/serverless persistence. |
| `JWT_SECRET` | Signing key for authentication tokens; required in production and must be at least 16 characters. |
| `APP_URL` | Public application URL used for verification and password-reset links; required in production. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Optional SMTP delivery settings. Without SMTP, development email links are written to the server console. |
| `GEMINI_AGENT_MODEL`, `GEMINI_VISION_MODEL` | Optional model overrides. |
| `AGENT_MAX_TURNS`, `AGENT_GLOBAL_DEADLINE_MS` | Optional AI-agent limits. |

For Vercel/serverless deployment, configure the production environment variables and a reachable MongoDB database. The repository includes `vercel.json` for routing; deployment setup and provider-specific credentials are not included.

## Checks

```sh
npm run lint
npm test
npm run build
```

## Health and privacy

FamCare provides general food and nutrition information, not medical advice or clinical nutrition therapy. Do not use it as a substitute for guidance from a qualified clinician or registered dietitian. The included health-condition dataset documents its own sources and limitations in `server/data/README.md`.

FamCare's tests verify that family-member health-profile details are excluded from Gemini requests. Gemini-powered features may send submitted food/product details, label images, or grocery-list audio to Google. Review the provider's terms and privacy practices before using these features, and avoid submitting sensitive personal information. Keep API keys, SMTP credentials, JWT secrets, database connection strings, and local user data out of the repository.

## License

No license is included. All rights remain with the copyright holder; public availability does not by itself grant permission to reuse or redistribute the project.
