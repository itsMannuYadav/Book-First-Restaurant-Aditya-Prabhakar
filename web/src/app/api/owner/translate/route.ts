import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { ownerErrorResponse, requireOwnerModule } from "@/lib/owner/auth";
import { checkRateLimit, pruneRateLimitBuckets } from "@/lib/orders/rate-limit";
import {
  MAX_TRANSLATION_LENGTH,
  MENU_LANGUAGES,
  isMenuLanguage,
} from "@/lib/i18n/languages";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_TEXTS = 200;

const bodySchema = z.object({
  lang: z.string().refine(isMenuLanguage, "Unsupported language."),
  texts: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        text: z.string().min(1).max(MAX_TRANSLATION_LENGTH),
      }),
    )
    .min(1)
    .max(MAX_TEXTS, `Translate at most ${MAX_TEXTS} texts at a time.`),
});

const resultSchema = z.object({
  translations: z.array(z.object({ id: z.string(), text: z.string() })),
});

/** A whole menu per owner every few minutes is plenty; this caps API spend. */
const MAX_PER_WINDOW = 10;
const WINDOW_MS = 10 * 60 * 1000;

const SYSTEM_PROMPT = `You translate restaurant menu text for guests reading a QR menu on their phone.
Write natural, appetising menu language a local restaurant would print — short, not literal word-for-word.
Keep dish names guests know by their English or original name (Cappuccino, Margherita, Tiramisu, Biryani) in that form, written in the target script.
Keep numbers, sizes (8", 12 in), units and brand names as they are.
Return one translation for every input id, unchanged ids, and nothing else.`;

export async function POST(request: Request) {
  try {
    const actor = await requireOwnerModule(request, "menu");

    if (!process.env.ANTHROPIC_API_KEY) {
      return NextResponse.json(
        {
          code: "NOT_CONFIGURED",
          message: "Auto-translate isn’t set up on this server yet.",
        },
        { status: 503 },
      );
    }

    pruneRateLimitBuckets();
    const limit = checkRateLimit(`translate:${actor.uid}`, MAX_PER_WINDOW, WINDOW_MS);
    if (!limit.ok) {
      return NextResponse.json(
        { code: "RATE_LIMITED", message: "Too many auto-translate requests. Try again in a few minutes." },
        { status: 429 },
      );
    }

    const { lang, texts } = bodySchema.parse(await request.json());
    const language = MENU_LANGUAGES[lang as keyof typeof MENU_LANGUAGES];

    const client = new Anthropic();
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: "low",
        format: betaZodOutputFormat(resultSchema),
      },
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Translate each "text" from English into ${language.name} (${language.native}).\n\n${JSON.stringify(texts)}`,
        },
      ],
    });

    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return NextResponse.json(
        { code: "TRANSLATE_FAILED", message: "Couldn’t translate this menu. Try again or fill it in by hand." },
        { status: 502 },
      );
    }

    // Keep only ids we asked for, trimmed to the stored length.
    const wanted = new Set(texts.map((t) => t.id));
    const translations: Record<string, string> = {};
    for (const { id, text } of response.parsed_output.translations) {
      const value = text.trim().slice(0, MAX_TRANSLATION_LENGTH);
      if (wanted.has(id) && value) translations[id] = value;
    }
    return NextResponse.json({ translations });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      return NextResponse.json(
        { code: "BUSY", message: "Auto-translate is busy right now. Try again in a minute." },
        { status: 503 },
      );
    }
    if (err instanceof Anthropic.APIError) {
      console.error("[translate]", err.status, err.message);
      return NextResponse.json(
        { code: "TRANSLATE_FAILED", message: "Auto-translate failed. Try again or fill it in by hand." },
        { status: 502 },
      );
    }
    return ownerErrorResponse(err);
  }
}
