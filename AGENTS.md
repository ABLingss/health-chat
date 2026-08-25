# Repository agent instructions

## Delegation policy

- All delegated/sub-agent work in this repository must use the globally registered `luna_worker` agent.
- Do not invoke an unnamed/default sub-agent. Every delegation request must explicitly name `luna_worker`.
- Keep each `luna_worker` task narrow, independently verifiable, and free of unrelated changes.
- The coordinating agent remains responsible for architecture decisions, integrating results, resolving conflicts, and final verification.
- Global agent definition: `/root/.codex/agents/luna-worker.toml`.

## Product constraints

- Treat health data as sensitive. Never place provider API keys in browser or mini-program bundles.
- Keep domain logic platform-neutral TypeScript; browser, cloud-function, and future WeChat adapters belong at the edges.
- Prefer local-first storage for health records. Cloud persistence is opt-in and must be explicitly documented.
- LLM output is educational guidance, not diagnosis. Deterministic calculations and safety rules must run before generative explanation.
- Avoid heavy UI kits, general-purpose backend frameworks, and premature microservices.
