// Server-only: sends a document or image to Claude and returns the structured tool input.
// With the ANTHROPIC_API_KEY secret set, calls the Anthropic API directly; otherwise uses the Lovable AI Gateway.
import { generateMessage } from "@lovable.dev/ai-gateway";

export type ClaudeContent =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: "image/jpeg" | "image/png" | "image/webp"; data: string } }
  | { type: "document"; source: { type: "base64"; media_type: "application/pdf"; data: string } };

export type ClaudeTool = { name: string; description: string; input_schema: { type: "object"; [k: string]: unknown } };

type ToolUseBlock = { type: "tool_use"; input: unknown };
type ClaudeResponse = { stop_reason?: string | null; content?: Array<{ type: string } | ToolUseBlock> };

const DIRECT_MODEL = "claude-sonnet-4-5";
const GATEWAY_MODEL = "anthropic/claude-sonnet-5";

export async function callClaudeTool(args: {
  system: string;
  content: ClaudeContent[];
  tool: ClaudeTool;
}): Promise<unknown> {
  const body = {
    max_tokens: 16000,
    system: args.system,
    messages: [{ role: "user" as const, content: args.content }],
    tools: [args.tool],
    tool_choice: { type: "tool" as const, name: args.tool.name },
  };

  let response: ClaudeResponse;
  const apiKey = process.env["ANTHROPIC_API_KEY"];
  if (apiKey) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ ...body, model: DIRECT_MODEL }),
    });
    if (!res.ok) {
      console.error("Anthropic API error", res.status, await res.text());
      throw new Error(
        res.status === 401
          ? "The Claude API key was rejected. Check the ANTHROPIC_API_KEY secret."
          : "The AI reader could not process this file. Please try again.",
      );
    }
    response = (await res.json()) as ClaudeResponse;
  } else {
    response = (await generateMessage({ ...body, model: GATEWAY_MODEL })) as ClaudeResponse;
  }

  if (response.stop_reason === "max_tokens") {
    throw new Error("This part of the file has too many lines to read at once.");
  }
  const block = response.content?.find((b): b is ToolUseBlock => b.type === "tool_use");
  if (!block) throw new Error("The AI reader returned no rows.");
  return block.input;
}
