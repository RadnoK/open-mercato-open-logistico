# Open Logistico

AI-powered customs clearance assistant built on [Open Mercato](https://github.com/nicemarcato/open-mercato).

**Production:** https://ol-prod-171913286164.europe-west1.run.app

## Overview

Open Logistico automates the first step of customs clearance: upload shipping documents (Bill of Lading, Commercial Invoice, Packing List), extract structured data via LLM, cross-validate consistency between documents, and get HS tariff code suggestions from the Polish ISZTAR4 API for the customs agent to confirm.

Key capabilities:

- **Document classification** — LLM identifies which uploaded PDF is a B/L, Invoice, or Packing List
- **Structured extraction** — LLM parses each document into typed fields (parties, weights, items, etc.)
- **Cross-document validation** — compares shared fields across documents and flags mismatches
- **HS code lookup** — hybrid search using pgvector semantic index + LLM-guided ISZTAR4 tree walking

## Tech Stack

- **Framework:** Next.js App Router (TypeScript)
- **ORM:** MikroORM (PostgreSQL)
- **DI:** Awilix
- **Validation:** Zod
- **AI:** Vercel AI SDK with OpenRouter (provider-agnostic)
- **Infrastructure:** Google Cloud Run, Cloud SQL, OpenTofu

## Prerequisites

- Node.js >= 24
- Yarn 4
- PostgreSQL (local or remote)

## Getting Started

```bash
# Clone the repo
git clone git@github.com:RadnoK/open-mercato-open-logistico.git
cd open-mercato-open-logistico

# Configure environment
cp .env.example .env
# Edit .env with your database credentials, secrets, and API keys

# Install dependencies
yarn install

# Run database migrations
yarn db:migrate

# Bootstrap DB and create first admin account
yarn initialize

# Start dev server
yarn dev
```

The app will be available at `http://localhost:3000`.

## Key Commands

| Command | Purpose |
|---|---|
| `yarn dev` | Start dev server |
| `yarn build` | Build for production |
| `yarn generate` | Regenerate `.mercato/generated/` |
| `yarn db:generate` | Create migration for entity changes |
| `yarn db:migrate` | Apply pending migrations |
| `yarn initialize` | Bootstrap DB + first admin account |
| `yarn typecheck` | Run TypeScript type checking |
| `yarn lint` | Run ESLint |
| `yarn test` | Run unit tests |

## Project Structure

```
src/
  modules/           # Application modules (auto-discovered)
    customs_clearance/  # Main module: document processing & HS classification
  lib/               # Shared utilities (AI provider, etc.)
infra/
  prod/              # Production OpenTofu config (GCP Cloud Run)
  _common/           # Shared Terraform modules
.ai/
  prd/               # Product reference documents (sample PDFs, API docs)
  specs/             # Technical specifications
  guides/            # Framework development guides
  skills/            # AI agent skill definitions
```

## Infrastructure

Production is deployed to **Google Cloud Run** (`europe-west1`) via GitHub Actions on every push to `main`. Infrastructure is managed with **OpenTofu** (see `infra/`).

## License

[MIT](LICENSE)
