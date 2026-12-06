# Repository Guidelines

Static Astro Starlight source for [docs.ekubo.org](https://docs.ekubo.org). Pages are Markdown with YAML front matter; `astro.config.mjs` defines navigation, and `src/pages/api/index.astro` renders the unified OpenAPI reference. This source repository is public, and so is everything built into `dist/`.

The same pages also build for `https://ekubo.org/docs/` (`DOCS_SITE=https://ekubo.org DOCS_BASE=/docs/`). Link to another page or a file in `public/` with a root-relative path such as `/wallet/approvals/`; the build adds the base path. Never write `https://docs.ekubo.org/...` for a page on this site. In a component, prefix paths with `import.meta.env.BASE_URL`.

Treat everything pushed here as published: commit messages, branch names, pull requests, and file contents. Keep internal tracker identifiers, task titles, and coordination notes out of all of them. If your local branch name carries an internal identifier, keep it locally and push under a neutral, descriptive name, for example `git push origin HEAD:refs/heads/docs/<topic>`.

## The cardinal rule: verify against code, not prose

Every factual claim must be checked against the contracts, the SDK sources, or a live on-chain read — **not** against another written document. Nearly every error found in this repository came from trusting a write-up that had drifted from the code:

| Stale source                                  | What it caused                                                                      |
| --------------------------------------------- | ----------------------------------------------------------------------------------- |
| A proposal pinned to an old release candidate | Documented `Ve33EmissionRateScheduler`, a contract deleted months earlier           |
| A repository README                           | A `docker run` migration command that cannot execute                                |
| A contract's own markdown doc                 | Said a swap fee goes to the extension owner; the code credits the extension itself  |
| A contract's natspec comment                  | Described MEV capture as priority-fee based; the implementation uses price movement |
| The original 2024 GitBook                     | Governance parameters five config versions out of date                              |

When the code and a document disagree, **the code wins** — and the document should be reported upstream.

Read the code in `~/IdeaProjects/ekubo`: `evm-contracts`, `starknet-contracts`, `governance`, `yul-router`, `indexer`, `rust-sdk`.

### Read live values rather than repeating them

Anything configurable on-chain must be read, not copied from a prior version of the page:

```sh
# Starknet governance parameters
starkli call <governor> get_config --rpc <rpc>

# EVM immutables (e.g. protocol fee)
cast call <positions> "SWAP_PROTOCOL_FEE_X64()(uint64)" --rpc-url <rpc>
```

Cite such values as _current_ and point readers at the getter. Check the source before calling a value configurable: an `immutable` set in a constructor is fixed for that deployment and differs only between deployments, while a value with an owner-gated setter can change at any block.

## Do not generalize across chains or contracts

Two failure modes worth naming, because both produced confidently wrong pages:

- **Chain scope.** EVM and Starknet differ in ways that invalidate blanket statements — Core is ownerless on EVM but owner-upgradeable on Starknet; call points are immutable on EVM but re-settable on Starknet; several extensions exist on only one chain. Say which chain a claim applies to, or verify it on both.
- **Contract scope.** A property of one contract is not a property of its siblings. "Position metadata renders on-chain" was true of `VeToken` and false of `Positions`. Verify the specific contract you are describing.

## Claims about returns

Do not assert that Ekubo structurally increases yield. Capital efficiency is a **concentration ratio**, not a higher expected return: a narrower range earns more fees per dollar _while in range_ and equally amplifies divergence loss and out-of-range frequency. State both sides, or state neither.

Avoid unsupported superlatives ("best execution", "most capital-efficient"). Prefer a checkable statement about a mechanism.

## Private repositories

These are **not public** — never link to them or describe their internals: `api`, `quoter-service`, `typescript-sdk`, `interface`, `incentives`, and the wallet and MCP server repos. You may use them to _verify_ a fact; document only the public surface:

| Instead of                | Reference                                                    |
| ------------------------- | ------------------------------------------------------------ |
| the `api` repo            | `https://prod-api.ekubo.org` and its OpenAPI document        |
| the `quoter-service` repo | `https://prod-api-quoter.ekubo.org` and its OpenAPI document |
| the `typescript-sdk` repo | the `@ekubo/sdk` npm package                                 |
| the `interface` repo      | `https://ekubo.org`                                          |

Before pushing, confirm every referenced repository is public:

```sh
grep -rhoE "github\.com/EkuboProtocol/[a-zA-Z0-9_-]+" --include="*.md" . | sort -u \
  | while read u; do r=${u##*/}; gh api repos/EkuboProtocol/$r \
      --jq "if .private then \"PRIVATE: $r\" else empty end"; done
```

## Structure

Sections, in navigation order, each with a distinct job:

- **About Ekubo** — what the protocol is; accessible, no implementation detail
- **Products** — what you can do with it, one page per facet
- **Concepts** — how the protocol works, chain-agnostic where possible
- **Comparisons** — factual decision pages against named alternatives; every claim sourced, each page says when the alternative fits better, no rankings or superlatives
- **User Guides** — task-oriented instructions for the app
- **Integration Guides** — task-oriented instructions for developers
- **Reference** — lookup material: addresses, APIs, math, audits

Put a page where a reader would look for it, not where it was first written. Reference material belongs in Reference even if it started as a concept.

Do not restate math that has canonical published references. Link the reference and document only what is Ekubo-specific — see `reference/pool-math.md`.

## Frontend clarity

- Cut taglines, helper text and secondary labels. If a screen needs them to make
  sense, fix the layout.
- Make the best decision that will elevate all three: the user experience (UX),
  developer experience (DX), and agent experience (AX) always, without breaking
  anything.
- Apply this to the documentation site's interface and redundant promotional
  copy. Preserve substantive explanations, reference material, accessible names,
  required metadata, and instructions readers need to complete their task.
- Prefer clear navigation, hierarchy, and action labels; verify changed layouts
  at narrow and desktop widths and with keyboard navigation.

## Style

- Front matter carries a one-sentence `description` on every page
- Emoji live in `SUMMARY.md` only; page `# H1`s are plain
- Prefer prose over bullet fragments for explanation; use tables for enumerable facts
- Write for a reader who has not read the other pages

## Before you commit

- Every moved or renamed page gets a mapping in `scripts/legacy-routes.mjs`; the build regenerates `public/_redirects`
- `astro.config.mjs` lists every authored page except the hidden 404 page, and every listed page appears exactly once
- All relative links and `/assets/` references resolve — note that moving a page changes its directory depth and silently breaks `../` paths
- `bun run check` and `bun run build` pass, including live OpenAPI synchronization
- `bun run lint` and `bun run format:check` pass (`bun run format` applies Prettier)
- `bun run check:legacy`, `bun run check:a11y`, `bun run check:overflow`, `bun run check:theme`, and `bun run check:api` pass against a local preview
- No em dashes or entities introduced inside fenced code blocks; shell flags such as `--rm` intact

## Lint Policy

- CI runs `bun run format:check`, `bun run lint` and `bun run check` on every push and
  pull request.
- `bun run lint` runs oxlint with the rules in `.oxlintrc.json`: `complexity`, capped at
  10 per function, and a set of type-aware TypeScript rules (floating and misused
  promises, template and `+` operands, needless type assertions and so on). Warnings and
  unused disable comments fail too.
- Known violations are recorded per file and rule in `lint-suppressions.json`. A new
  violation fails; after fixing one, run `bun run lint:prune` and commit the smaller file.
  Never raise a count.
- Prefer splitting a function over adding `// oxlint-disable-next-line complexity`.
  If a disable really is the right call (a table-driven or numeric routine where the
  branches are the point), put the reason on the line above it.
- Prettier stays the formatter here because oxfmt cannot format `.astro` files.
