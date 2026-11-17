# AI setup (free: GitHub Models)

The app never talks to an AI service directly. It calls the Supabase Edge Function `ai` (already deployed to project **naal-plan**), which checks that you are signed in, limits usage per user per day, and calls the model with a key that only lives on the server.

## 1. Create a free GitHub token (2 minutes)
1. https://github.com/settings/personal-access-tokens → **Generate new token (fine-grained)**.
2. Name: `naal-plan-ai`, expiration: your choice (e.g. 90 days), repository access: **Public repositories (read-only)** is fine.
3. Under **Permissions → Account permissions**, set **Models → Read**.
4. Generate, and copy the token (starts with `github_pat_`).

## 2. Save it as a secret in Supabase (never in chat or in the repo)
Supabase dashboard → project **naal-plan** → **Edge Functions → Secrets** → **Add new secret**:

| Name | Value |
|---|---|
| `AI_KEY` | your GitHub token |

Optional secrets:

| Name | Default | Meaning |
|---|---|---|
| `AI_MODEL` | `openai/gpt-4o-mini` | any model id from the GitHub Models catalog that supports chat (and images, for avatar detection) |
| `AI_BASE_URL` | `https://models.github.ai/inference` | any OpenAI-compatible endpoint |
| `AI_DAILY_LIMIT` | `60` | AI requests per user per day (max 500) |
| `AI_KEY2`, `AI_BASE_URL2`, `AI_MODEL2` | none | a fallback provider (for example Google Gemini's OpenAI-compatible endpoint with a free key) |

## 3. Use it
Sign in under Settings → Cloud sync, then open the **AI** tab. Free tiers have rate limits; if you hit them the app says so.

## Notes
- Your messages and a short summary of your data (tasks, spending totals, budget numbers) are sent to the model provider to answer you. Avatar detection sends a small copy of your photo only after you confirm.
- The budget numbers are always calculated by the app. The AI only explains them.
- The function source is in `supabase/functions/ai/index.ts`.
