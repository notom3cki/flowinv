// Server-only: sends a document or image to Claude and returns the structured tool input.
// All model calls go through the Lovable AI Gateway (no API key to manage).
import { generateMessage } from "@lovable.dev/ai-gateway";

export type ClaudeContent =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: "image/jpeg" | "image/png" | "image/webp"; data: string } }
  | { type: "document"; source: { type: "base64"; media_type: "application/pdf"; data: string } };

export type ClaudeTool = { name: string; description: string; input_schema: { type: "object"; [k: string]: unknown } };

type ToolUseBlock = { type: "tool_use"; input: unknown };
type ClaudeResponse = { stop_reason?: string | null; content?: Array<{ type: string } | ToolUseBlock> };

const MODEL = "anthropic/claude-sonnet-5";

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

  const response = (await generateMessage({ ...body, model: MODEL })) as ClaudeResponse;

  if (response.stop_reason === "max_tokens") {
    throw new Error("This part of the file has too many lines to read at once.");
  }
  const block = response.content?.find((b): b is ToolUseBlock => b.type === "tool_use");
  if (!block) throw new Error("The AI reader returned no rows.");
  return block.input;
}
