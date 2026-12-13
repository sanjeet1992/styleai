import type { OutfitSuggestion, StylistRequest } from "@/lib/stylist-engine";
import type { AppEnv } from "../types";

/**
 * Writes a short, friendly note for each outfit. The outfit ITEMS always come from the
 * rule engine over real catalogue rows; a provider can only phrase the explanation.
 */
export interface StylistNarrator {
  readonly name: string;
  readonly isAi: boolean;
  narrate(req: StylistRequest, outfit: OutfitSuggestion): Promise<string>;
}

export class RulesNarrator implements StylistNarrator {
  readonly name = "rules";
  readonly isAi = false;
  async narrate(req: StylistRequest, o: OutfitSuggestion): Promise<string> {
    const pieces = o.items.map((i) => i.name.toLowerCase()).join(", ");
    const why = o.reasons[0] ? ` Picked because ${o.reasons[0].charAt(0).toLowerCase()}${o.reasons[0].slice(1)}.` : "";
    return `A ${req.occasion} look built from ${pieces}, within your ₹${req.budgetRupees.toLocaleString("en-IN")} budget.${why}`;
  }
}

/** Cloudflare Workers AI. Model availability & pricing change — verify in the dashboard. */
export class WorkersAiNarrator implements StylistNarrator {
  readonly name = "workers-ai";
  readonly isAi = true;
  constructor(
    private readonly ai: NonNullable<AppEnv["AI"]>,
    private readonly model = "@cf/meta/llama-3.1-8b-instruct",
    private readonly fallback = new RulesNarrator(),
  ) {}
  async narrate(req: StylistRequest, o: OutfitSuggestion): Promise<string> {
    try {
      const items = o.items.map((i) => `${i.slot}: ${i.name} by ${i.brand}`).join("; ");
      const out = (await this.ai.run(this.model, {
        messages: [
          {
            role: "system",
            content:
              "You are a concise fashion stylist for an Indian audience. Write 2 sentences explaining why the given outfit works for the occasion. Do not mention prices, discounts or products not listed. No emojis.",
          },
          { role: "user", content: `Occasion: ${req.occasion}. Style: ${req.style ?? "any"}. Outfit: ${items}.` },
        ],
        max_tokens: 120,
      })) as { response?: string };
      const text = out.response?.trim();
      return text && text.length > 10 ? text.slice(0, 400) : this.fallback.narrate(req, o);
    } catch (e) {
      console.error("[stylist] workers-ai failed, using rules", e);
      return this.fallback.narrate(req, o);
    }
  }
}

export function getNarrator(env: AppEnv): StylistNarrator {
  if (env.STYLIST_PROVIDER === "workers-ai" && env.AI) return new WorkersAiNarrator(env.AI);
  return new RulesNarrator();
}
