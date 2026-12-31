# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A two-person household in Spain (one technical user and one non-technical partner) planning 14 days of meals and buying groceries together in Mercadona. They use Mesa directly on mobile inside the supermarket; they do not export the list to WhatsApp.

## Product Purpose

Solve the Stigler diet problem combined with palatability: choose a manageable set of repeatable recipes across 14 days without causing meal fatigue, minimizing total cost and food waste by reusing whole Mercadona packages across recipes while meeting each person's independent nutritional targets.

## Positioning

Exact MILP optimization (run in-browser via WebAssembly so serverless timeouts never reduce mathematical rigor) paired with real Mercadona catalog package sizes and prices (CP 08191), household pantry stock and expiry tracking, and conflict-safe shared synchronization.

## Operating Context

- Private authenticated two-user workspace restricted via `AUTHORIZED_EMAILS`.
- PDF cookbook import pipeline with OCR fallback and manual draft-page review queue.
- Desktop and mobile biweekly menu planning with concise meal cards (dish selector and pin control; daily macro/sodium summaries and per-meal portion counts are intentionally omitted from the menu view).
- Direct one-handed mobile shopping checklist grouped by Mercadona aisles inside the store.

## Capabilities and Constraints

- The strict MILP model always runs first; flexible mode is exclusively a last resort when strict MILP returns no verified solution.
- Infrastructure limits (such as Vercel's 60 s serverless timeout) are solved through architecture (client-side WASM Web Worker, async jobs), never by weakening mathematical rigor.
- PDF sodium baseline estimation (`resolveSodiumBaseline`) with confirmable «Sodio estimado» badges is intentional product behavior.
- In Perfiles, targets marked as «origen profesional» do not require an extra unlock step before editing.
- Spanish `vosotros` is the product's voice across all user-facing copy and notifications.
- Shopping happens directly inside Mesa on mobile rather than via WhatsApp exports.
- The menu view intentionally omits daily per-person nutritional summaries (`Resumen diario`) and per-meal portion counts (`r.`) to keep the household meal grid calm and scannable; nutritional constraints remain strictly enforced by the optimizer.

## Brand Commitments

- Name: **Mesa**
- Voice: Warm, direct household Spanish (`vosotros`), honest and non-prescriptive health framing.
- Transparency: Cite real scientific sources (EFSA, WHO, NIDDK, ADA, NHS) when showing nutritional references, and clearly distinguish estimated vs. manually confirmed values.

## Evidence on Hand

- Live shared household workspace and Mercadona CP 08191 catalog backed by Supabase.
- Imported PDF cookbooks and verified recipe dataset in the household catalog.
- Clinical reference links embedded in `WellnessHome` and `Profiles`.
- No fabricated testimonials, pricing claims, or benchmarks.

## Product Principles

1. **Reuse whole packages and cut waste:** Repeat a manageable set of recipes across 14 days to finish every kilo or package purchased.
2. **Never sacrifice mathematical rigor:** Solve infrastructure constraints through architecture, not by relaxing the strict MILP formulation.
3. **Radical simplicity for a non-technical partner:** Clear next step, plain Spanish without internal jargon, and calm progressive disclosure.
4. **Safe shared editing:** Optimistic concurrency checks, explicit undo paths, and zero silent data loss.
5. **Direct in-store utility:** Aisle-grouped mobile shopping designed to be used directly with one hand in Mercadona.

## Accessibility & Inclusion

- WCAG AA contrast for text and interactive controls.
- Full keyboard navigation, logical heading hierarchy, and descriptive accessible names without noisy routine live announcements.
- Mobile touch targets of at least `44×44 px` for one-handed supermarket use.
- Respect `prefers-reduced-motion`.
