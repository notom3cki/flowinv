<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Unit conversion, invoice matching and product-card linking live in pure modules under `src/lib` (`units.ts`, `matching.ts`, `linking.ts`) with tests; AI only extracts printed values. Why: results must be repeatable.
- AI calls go through `src/lib/claude.server.ts`, loaded with a dynamic import inside server function handlers. Why: keeps keys and the SDK out of browser code.
- Backend logic uses `createServerFn`, not Edge Functions. Why: the platform does not allow new Edge Functions on this stack.
- Signed-in pages live under `src/routes/_authenticated/`; `/` stays a public landing page. Why: one route may claim `/`.
- Invoice lines match by exact code first, then by similar code plus name, then by name alone (thresholds in `src/lib/matching.ts`); the method and name score are stored on the line. Why: supplier codes vary between price list and invoice, and the user wants every such match visible and reversible.
- Account-owned data uses `created_by` with ownership validation triggers and RLS; invoice lines inherit invoice access and file policies use account ownership. `account_data_access` grants one account access to another; only admin-checked server functions manage grants. Why: private account data must remain isolated even through direct requests.
- The account selector scopes all lists and product linking to one accessible owner; its browser selection is not authorization. Why: granted access must not mix price lists or reports between accounts.
