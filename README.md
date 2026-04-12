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

## Hackathon Feedback

### Overall Experience

Building Open Logistico during the hackathon was a great experience. The Open Mercato framework provided solid scaffolding that let us focus on the domain problem (customs clearance automation) rather than boilerplate. Having entity discovery, DI, API route conventions, and the backend UI toolkit out of the box meant we could go from zero to a working product with document parsing, LLM extraction, and HS code lookup in a very short time.

### What Worked Well

- **Module system** — the convention-based module structure made it easy to keep code organized and iterate fast. Adding new entities, API routes, and backend pages felt natural.
- **MikroORM + migration tooling** — `yarn mercato db generate` saved a lot of time. Schema changes were painless.
- **Backend UI primitives** — `DataTable`, `CrudForm`, and the form components let us build a usable admin interface without fighting CSS.
- **Extension system (UMES)** — being able to enrich and intercept other modules' behavior without forking was powerful.

### What Could Be Improved

- **Documentation gaps** — some framework features required reading source code in `node_modules` to understand edge cases. More examples in the guides would help.
- **Error messages** — when something was misconfigured (e.g., a missing export in a module file), the errors were sometimes cryptic. Better DX error messages would speed up debugging.
- **AI agent skills** — the `.ai/` skill system is a clever idea for onboarding AI assistants to the framework. It would be even better with more coverage of advanced patterns.

### Team Takeaways

It was awesome to meet smart devs at the hackathon. The collaborative energy was great, and we learned a lot from seeing how other teams approached their problems on the same framework. Would love to join again next time — maybe bringing along devs from our own company to get even more out of it.

### Final Verdict

Open Mercato is a promising framework for building business applications fast. The hackathon proved it can handle a real-world use case (customs clearance with AI-powered document processing) end to end. Looking forward to seeing where the framework goes next.

## License

[MIT](LICENSE)
