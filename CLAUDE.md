# Claude Code Guidelines

## Working Style

- Andreas is a builder, not a salesperson. Frame growth/sales work as engineering problems — "building a system that produces customers" — not as selling.
- Don't suggest building platform/product before getting customers. "Get me the customers and I will build it." Each new customer site IS a project that naturally drives platform improvements.
- Bias towards customer acquisition over speculative product work. Speed improvements come from repetition, not from pre-building features nobody's using yet.
- Keep things process-driven and mechanical, not relationship-based or soft-touch.

## Websites

- Every website gets its own design. Don't reuse another site's look, layout or styling as the starting point unless asked.

## Project Context

- **Product:** Online Front Door (onlinefrontdoor.co.uk), a managed online presence for local businesses. Parent company: Noodev8 (noodev8.com)
- **Start here:** `docs/STATUS.md` for pipeline and next actions, `docs/SALES_PROCESS.md`, `docs/BUSINESS_PLAN.md` (pricing)

## Code

- Never add `eslint-disable` comments without confirming with the user first. Fix the underlying issue.
- Never use the `unoptimized` prop on `<Image>`. Configure `remotePatterns` in `next.config.ts` instead.
- Keep dependencies up to date
