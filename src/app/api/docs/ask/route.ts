import Anthropic from "@anthropic-ai/sdk";
import { getCurrentAdmin } from "@/app/admin/_data/session";
import { loadGuides } from "@/features/documentation/load";
import { searchDocs } from "@/features/documentation/search";

/**
 * POST { question } → { answer, sources }: a short answer to an admin's question, written only from the Documentation
 * guides. The same search the page uses picks the sections; the model sees only those, must cite them, and says so
 * when they don't cover the question, so it can't invent product behaviour. Needs ANTHROPIC_API_KEY on the server;
 * without it the page hides the button and this answers 404. Admins only.
 */
const MAX_QUESTION = 300;
const SECTIONS = 6;

const SYSTEM = `You answer questions from staff at the Social Development Centre (SDC) about Potluck, the admin portal they use to manage members, emails and payments.

Rules:
- Use only the numbered documentation sections in the user's message. Never add steps, buttons or behaviour they don't describe.
- If the sections don't answer the question, say "The guides don't cover that yet." and suggest the closest section, or asking another admin.
- Write for someone who is not technical: short sentences, plain words, the button names exactly as written in the sections.
- Give steps as a short numbered list when the question is how to do something. Keep the whole answer under 150 words.
- Cite the sections you used inline as [1], [2].
- No headings, no markdown other than numbered lists.`;

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "Answers aren't set up." }, { status: 404 });
  if (!(await getCurrentAdmin())) return Response.json({ error: "Sign in again to get an answer." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { question?: unknown } | null;
  const question = typeof body?.question === "string" ? body.question.trim().slice(0, MAX_QUESTION) : "";
  if (!question) return Response.json({ error: "Type a question first." }, { status: 400 });

  const { entries } = await loadGuides();
  const found = searchDocs(entries, question, SECTIONS);
  if (!found.length) return Response.json({ answer: "The guides don't cover that yet.", sources: [] });
  const sources = found.map((e, i) => ({ n: i + 1, guide: e.guide, id: e.id, title: e.title, guideLabel: e.guideLabel }));
  const context = found.map((e, i) => `[${i + 1}] ${e.guideLabel} › ${e.title}\n${e.text}`).join("\n\n");

  try {
    const client = new Anthropic();
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 2000, // a deliberately short answer
      output_config: { effort: "low" },
      // If the model declines, the API retries on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content: `Documentation sections:\n\n${context}\n\nQuestion: ${question}` }],
    });
    if (response.stop_reason === "refusal") {
      return Response.json({ answer: "The guides don't cover that yet.", sources: [] });
    }
    const answer = response.content
      .flatMap((b) => (b.type === "text" ? [b.text] : []))
      .join("")
      .trim();
    // Only list the sections the answer cites.
    const cited = sources.filter((s) => answer.includes(`[${s.n}]`));
    return Response.json({ answer, sources: cited.length ? cited : sources.slice(0, 3) });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return Response.json({ error: "Too many questions at once. Try again in a minute." }, { status: 429 });
    }
    if (error instanceof Anthropic.APIError) {
      console.error("docs ask failed", error.status, error.message);
      return Response.json({ error: "The answer didn't load. Try again, or use the search results." }, { status: 502 });
    }
    throw error;
  }
}
