# Pantry to Plate

**Two dinner ideas from what you already have. See what you're missing before you pick.**

Built for the HelloPM Buildathon (Cohort 53).

## The problem

Someone at home with food in the fridge can't think of a meal they can actually make with it. Today they fall back on the same few dishes, search online, or ask friends on WhatsApp. In our survey (11 responses), 10 faced this decision at least twice in the past week, and "finding a recipe I could actually make" was the most named difficulty.

## The journey

1. **Describe what you have**: type it, or tap the mic and say it.
2. **Check your ingredients**: tap to leave items out, add missing ones, set your time and up to two cuisines.
3. **Compare two recipes**: each card shows what else you'd need *before* you open it, and flags recipes that run over your time.
4. **Cook along**: each step shows the quantities it uses, right next to the instruction. Save one meal on your device.

No sign-up, no personal data.

## How the AI works

| Step | Who does it |
| --- | --- |
| Turn free text or voice into ingredient chips, time and cuisine | AI model, structured output (falls back to a simple text split if unavailable) |
| Write two recipes with quantities and steps | AI model, strict JSON schema |
| Decide what is **Also needed** | Plain code (`lib/pantry.js`), not the model, so a missing ingredient is never forgotten |
| Flag recipes over the time limit | Plain code |

The AI provider is switchable with one setting: Google Gemini (default, free tier), OpenAI or Groq, all through the same OpenAI-compatible request.

Guardrails: input length and ingredient-count limits, user text treated as data in prompts, a light rate limit, and an "AI-generated" label with a food-safety note.

## Run it yourself

```bash
npm install
cp .env.example .env.local   # add your AI_API_KEY
npm run dev                  # http://localhost:3000
npm test                     # matching and API-client tests
```

## Deploy on Vercel

1. vercel.com → **Add New → Project** → import `pantry-to-plate` from GitHub.
2. Before deploying, open **Environment Variables** and add:
   - `AI_API_KEY`: your key from Google AI Studio (aistudio.google.com → Get API key)
   - `AI_PROVIDER` (optional): `gemini` (default), `openai` or `groq`
   - `AI_MODEL` (optional): override the default model if the provider has retired it
   - `GROQ_API_KEY` (optional, recommended): a free Groq key used automatically when Gemini is busy
3. **Deploy.** Every push to `main` redeploys automatically.

On Gemini's free tier, Google may use requests to improve its products, so the app tells users not to include personal details. On a paid provider, set a spending limit before sharing the link.

## Credits

The two-column cook-along layout is inspired by [GridRecipe](https://gridrecipe.com/about-the-format).
