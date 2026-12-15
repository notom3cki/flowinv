# Flowinv

Build a web app (mobile-friendly, installable as PWA) for a food business

to track supplier contract prices. Backend: Python FastAPI + PostgreSQL.



Tab 1, "Price list" (build this first):

- Table of contract prices: supplier, product code, description, pack size,

  units per case, price per case (EUR), search box on top.

- Upload button for Excel (.xlsx) or PDF price lists from a supplier.

- An AI vision/document model reads the file and extracts rows

  (code, description, pack size, units per case, price per case).

- Show extracted rows in a preview table. The user can edit them,

  then approves, and only then they are saved as contract prices.

- Button "Add price" for manual entry.



Rules:

- Price is stored per case/pack, never per kg.

- Every price belongs to a supplier. Start with one supplier: Plassey Food.

- Same product from different suppliers can be linked to one shared

  product card; when unsure, ask the user and remember the decision.

- Unit conversion (e.g. 10 kg case vs 1 kg case) is done in plain code,

  not by AI, so results are repeatable.



Use this database schema: [wklej tutaj kod SQL z mojej poprzedniej odpowiedzi]

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://flowinv.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a4797992-ba42-4ae3-9fa7-76203e6bc537).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
