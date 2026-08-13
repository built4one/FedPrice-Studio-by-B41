# Current State Audit

## Overview
The "FedPrice Studio" (previously PTW Intelligence Suite) is currently a React prototype using Next.js App Router, Tailwind CSS, and Shadcn UI. The architecture relies on client-side state and mock data (in `RUNS` and `RUN_DATA` variables) to simulate a complete workflow.

## Existing Components and Routes
- `/app/page.tsx`: Landing page. Preserved but requires branding updates to "Federal Pricing Studio by B41" and removal of fake claims.
- `/app/dashboard/page.tsx`: Dashboard with mock data. Must be replaced with real Firestore integration and tenant isolation.
- `/app/run/new/page.tsx`: Intake form with fake file processing (using `setTimeout`). Will be rebuilt into a real intake flow.
- `/app/run/[id]/page.tsx`: Workspace populated with hardcoded `RUN_DATA`. Will be replaced with real data models and a multi-step workflow.

## Security Defects & Misleading Behavior
- **SAM.gov & Gemini API Keys**: Need to ensure zero client-side leakage. Any `NEXT_PUBLIC_GEMINI_API_KEY` must be removed and replaced with a server-side only `process.env.GEMINI_API_KEY` and `process.env.SAM_API_KEY`.
- **Misleading Data**: The mock data in the dashboard and workspace creates a false sense of capabilities (e.g. "MATH_ENGINE: OPTIMAL", fake PWin, fake competitor ranges). All of this must be removed and replaced with explicit provenance labels.
- **Client-side state**: Currently, there is no real backend. Everything needs to be moved to a robust persistence layer (Firebase).

## Architecture Gaps
- Lack of authentication and tenant isolation (Organization -> Opportunity structure).
- No deterministic pricing engine (all wrap-rates were simulated/mocked).
- No actual AI extraction utilizing structured outputs (Zod/JSON Schema).

## Action Plan
1.  **Security**: Remove any mock API keys, enforce server-side secrets. Provision Firebase Auth and Firestore.
2.  **Persistence Layer**: Create Firestore repositories for `Organization`, `Opportunity`, `Scenario`, `Assumption`, etc.
3.  **Pricing Engine**: Implement a deterministic TypeScript pricing engine (pure functions) for calculating labor, non-labor, pools, wrap rates, and margins.
4.  **UI/UX Overhaul**: Adopt the requested "Modern federal consulting environment" theme. Deep navy/charcoal, white/soft gray surfaces. 
5.  **Workflow Implementation**: Build the new canonical structure (`Portfolio`, `Intake`, `Intelligence`, `Pricing`, `Scenarios`, `Decision`, `Deliverables`).
6.  **AI Integration**: Use the `@google/genai` SDK with Zod schemas for structured extraction of opportunities from SAM.gov notices or file uploads.
