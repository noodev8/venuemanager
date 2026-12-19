# Claude Code Guidelines

## Working Style

- Andreas is a builder, not a salesperson. Frame growth/sales work as engineering problems — "building a system that produces customers" — not as selling.
- Don't suggest building platform/product before getting customers. "Get me the customers and I will build it." Each new customer site IS a project that naturally drives platform improvements.
- Bias towards customer acquisition over speculative product work. Speed improvements come from repetition, not from pre-building features nobody's using yet.
- Keep things process-driven and mechanical, not relationship-based or soft-touch.

## Websites

- Every website gets its own design. Don't reuse another site's look, layout or styling as the starting point unless asked.

## Project Context

- **This repo:** Venue Manager, the platform (API and admin) behind Brookfield Web's customer websites. Parent company: Noodev8 (noodev8.com)
- **Business docs** (plan, pricing, sales, pipeline) live in the Brookfield Web project (`D:\projects\websites\brookfieldweb`), not here
- **Start here:** `docs/SITES.md` for which sites use the platform, `docs/new-site-setup/checklist.md` to add one

## Code

- Never add `eslint-disable` comments without confirming with the user first. Fix the underlying issue.
- Never use the `unoptimized` prop on `<Image>`. Configure `remotePatterns` in `next.config.ts` instead.
- Keep dependencies up to date
