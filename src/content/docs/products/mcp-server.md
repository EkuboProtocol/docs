---
description: >-
  Connect an AI agent to Ekubo: quotes, pool and position data, and unsigned
  execution plans for Ekubo, Uniswap, Curve, Aave, Morpho, Sky, Lido, Merkl,
  and Aerodrome, plus MoonPay and Coinbase on- and off-ramps, over the Model
  Context Protocol
title: "MCP server"
---

Ekubo runs a public [Model Context Protocol](https://modelcontextprotocol.io/) server at **`https://mcp.ekubo.org/mcp`**. It gives AI agents first-class access to Ekubo — resolving tokens, quoting swaps, reading pools and positions, and building transactions — without scraping a web interface.

Because an execution plan is signer-neutral calldata rather than an Ekubo-specific document, the server's coverage does not stop at Ekubo: it also prepares Aave V3, Morpho Vault V2, Sky Savings, Lido, Merkl, and Aerodrome actions, and quotes swaps from 0x and bridges from Across, LayerZero, and LI.FI alongside Ekubo's own.

The server is **non-custodial and read-only with respect to keys**. It never holds funds, never signs, and never submits. Tools that produce a transaction return a reference to an unsigned _execution plan_; signing and submission happen in the user's own wallet tooling.

## Task guides

[Compare swap quotes with an AI agent](/integration-guides/compare-swap-quotes-with-an-agent/) walks through indicative, read-only EVM quote comparison. Execution is a separate continuation.

[Migrate a Uniswap v3 integration](/integration-guides/migrating-from-uniswap-v3/) maps the semantic differences and adapter work needed to integrate Ekubo on EVM chains. Plan for a new adapter rather than a drop-in replacement.

## Connecting

The server speaks Streamable HTTP and requires no authentication.

### Claude Desktop

Claude Desktop manages remote MCP servers as account-level custom connectors. Do not add the hosted Ekubo server to `claude_desktop_config.json`; that file is for local stdio servers.

1. In Claude Desktop, open **Customize → Connectors**.
2. Click **+**, then select **Add custom connector**.
3. Name the connector **Ekubo**.
4. Enter **`https://mcp.ekubo.org/mcp`** as its remote MCP server URL.
5. Click **Add**, then enable Ekubo for the conversations where you want to use it.

On Team and Enterprise plans, an Owner or Primary Owner must first add the custom connector under **Organization settings → Connectors**. Members can then connect and enable it from **Customize → Connectors**. See [Anthropic's custom connector guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) for the current account and organization flows.

### Grok Build

Ekubo Wallet detects Grok Build and can install both its local wallet bridge and
this hosted companion into `~/.grok/config.toml`. To configure only the hosted
server manually, use Grok Build's native TOML shape:

```toml
[mcp_servers.ekubo]
url = "https://mcp.ekubo.org/mcp"
```

### Claude Code

```sh
claude mcp add --transport http ekubo https://mcp.ekubo.org/mcp
```

To share the server with everyone working in a repository, put the JSON from [Other MCP clients](#other-mcp-clients) in a `.mcp.json` file at the repository root instead.

### Codex

```sh
codex mcp add ekubo --url https://mcp.ekubo.org/mcp
```

The command writes this entry to `~/.codex/config.toml`, which you can also add by hand:

```toml
[mcp_servers.ekubo]
url = "https://mcp.ekubo.org/mcp"
```

### Cursor

Add the server to `.cursor/mcp.json` in a project, or to `~/.cursor/mcp.json` to use it in every project:

```json
{
  "mcpServers": {
    "ekubo": {
      "url": "https://mcp.ekubo.org/mcp"
    }
  }
}
```

### Other MCP clients

For clients that accept remote MCP servers in a local configuration file, add:

```json
{
  "mcpServers": {
    "ekubo": {
      "type": "http",
      "url": "https://mcp.ekubo.org/mcp"
    }
  }
}
```

`https://mcp.ekubo.org/mcp` serves every tool. For a smaller tool list, connect one protocol at a time: `https://mcp.ekubo.org/mcp/ekubo` has Ekubo's 20 core tools (tokens, swap and bridge quotes, pools, LP positions, transfers and rewards), and `https://mcp.ekubo.org/mcp/ekubo-advanced` has TWAMM orders, auctions and pool administration. To combine protocols on one connection, use `https://mcp.ekubo.org/mcp?protocols=ekubo+ekubo-advanced`. Tools behave the same on every endpoint, and `GET https://mcp.ekubo.org/` lists each endpoint with its tools. Safe multisig tools are not bundled: connect `https://mcp.ekubo.org/mcp/safe` as a separate server.

## What it can do

About 100 tools, grouped by what you're trying to accomplish. The catalog changes on its own schedule, so `https://mcp.ekubo.org/tools` — which returns the live list along with the server version and catalog revision it came from — is authoritative wherever this page has drifted.

| Area                                         | Capabilities                                                                                                                                                                                                                           |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tokens**                                   | Search the canonical token list by symbol, or look up exact chain/address pairs in batches of up to 1,000. Ordered by visibility priority so the preferred token wins ambiguous symbol matches.                                        |
| **Swaps**                                    | One call returns every available quote — Ekubo and 0x for same-chain swaps, Across, LayerZero, and LI.FI for cross-chain — each option already carrying the execution plan that executes it, so there is no separate preparation step. |
| **Pools**                                    | Read pool state and liquidity, list pool keys, derive pool IDs, decode pool configs, initialize pools, and correct a mispriced pool.                                                                                                   |
| **Liquidity positions**                      | List positions by owner, inspect a position, find candidate pools for a position, and prepare deposits, withdrawals, earnings claims, and transfers. Leftover [Ve33](/products/ve33/) LP positions can only be withdrawn.              |
| **DCA / TWAMM**                              | Place, collect, and stop orders, and execute virtual orders.                                                                                                                                                                           |
| **[Auctions](/reference/contracts/evm-v3/)** | Create an auction, complete it, and collect creator proceeds.                                                                                                                                                                          |
| **Rewards**                                  | List claimable Ekubo [rewards](/products/rewards/) for an owner and prepare claims, including recovery fund claims; surface boosted-fee, incentive, and projected ve(3,3) opportunities ranked by APR.                                 |
| **Other protocols**                          | Aave V3, Morpho Vault V2, Sky Savings, Lido, Merkl, Aerodrome, Curve, and Uniswap v2/v3/v4 — see [Protocols beyond Ekubo](#protocols-beyond-ekubo).                                                                                    |
| **Buy and sell crypto**                      | Create Coinbase and MoonPay links to buy or sell ETH or USDC for fiat, and read the status of a sale.                                                                                                                                  |
| **Transfers**                                | Prepare one ordered plan of 1 to 4,096 native, ERC-20, ERC-721, and ERC-1155 transfers on a chain, mixed freely.                                                                                                                       |
| **Utilities**                                | Revoke approvals, wrap and unwrap tokens, boost a pool manually, expand oracle capacity, unwrap old gEKUBO, trigger revenue buybacks, and export the token list to a wallet by reference.                                              |

It also publishes **resources** that document its own conventions — the canonical agent workflow, the LP position workflow, quote semantics across providers, the execution-plan handoff, the data API's OpenAPI spec, and a chain-indexed directory of deployed contract addresses. Agents can read these directly rather than guessing at usage.

Alongside those it publishes **skills** — `ekubo://skills/use-morpho`, `ekubo://skills/use-sky`, `ekubo://skills/use-lido`, `ekubo://skills/use-merkl`, and `ekubo://skills/use-aerodrome`, each with a `references/discovery.md` child naming the official endpoints and reads. They are also plain files over HTTPS, at `https://mcp.ekubo.org/skills/use-merkl/SKILL.md` and its siblings, so a client that does not speak MCP resources can still load them.

## Protocols beyond Ekubo

For Aave V3, Morpho Vault V2, Sky Savings, Lido, Merkl, Aerodrome, and Curve the server prepares transactions but is deliberately **not in the data path**. It holds a fixed, locally maintained deployment catalog — the addresses and the chains they were verified on — and returns unsigned calls against it. Live market, vault, queue, reward, and balance state is read by the agent from each protocol's own public API or through your wallet's RPC, never proxied, cached, or replayed by this server. What decides whether an action succeeds is the wallet's simulation of the exact calls.

[Supported protocols](/wallet/protocols/) lists the actions and chains for each.

### Merkl reward claims

[Merkl](https://merkl.xyz/) distributes incentive campaigns for hundreds of protocols. Rewards accrue off chain, are published as a Merkle root to a Distributor contract, and are claimed against a proof — so a claim's inputs necessarily come from Merkl's own API rather than from a chain.

The agent fetches them directly, from `https://api.merkl.xyz/v4/users/{address}/rewards/summary`, which is public and needs no key. What makes that safe is not trust in the response. `prepare_merkl_claim` folds every supplied proof into the Merkle root it implies, refuses a batch whose proofs fold to more than one root, and returns a read bundle asking the wallet for the root the chain is currently enforcing along with each already-claimed total and any claim-recipient override. A proof for a rotated tree, or for one still inside its dispute period, fails before anything is signed. Neither the server nor the wallet has to believe Merkl.

Three properties of Merkl's data are worth stating, because getting them wrong misreports what a user is owed:

- **`amount` is cumulative, not a delta.** The Distributor transfers `amount` minus what that address already claimed for that token, so the claimable figure is `amount - claimed`. Presenting `amount` overstates it, sometimes by everything already collected.
- **`pending` is not claimable.** It is earned but not yet in any published root, and adding it to `amount` double-counts.
- **Claiming for yourself needs no authorization.** Anyone may call `claim()` for a user and the tokens still go to that user, so enabling Merkl's autoclaim operator delegates gas and timing rather than custody.

`get_merkl_deployment` returns the Distributor address and the chains preparation is allowed on. Merkl lists 67 chains; the server pins the subset that answered `getMerkleRoot()` with a live root at that address, so an unverified chain is refused rather than served a plan nobody checked — ZKsync Era, which has no code at the address the other chains share, is the reason that check exists. One claim covers up to 32 reward tokens on a single chain.

This is distinct from `prepare_rewards_claim`, which claims Ekubo's own [incentive drops](/products/rewards/).

### Aerodrome

[Aerodrome](https://aerodrome.finance/) is the ve(3,3) exchange on Base, and it is the case where the no-proxy boundary costs nothing at all — because Aerodrome publishes no data API to be kept out of. Its data pipeline is **Sugar**: lens contracts that fold what would otherwise be dozens of calls into a single `eth_call` returning whole structs of pools, positions, veNFTs, epochs, and rewards.

So discovery here is an on-chain read, not an API call. `prepare_aerodrome_sugar_reads` returns the exact call bundle for one dataset, the wallet runs it against your own RPC, and the pool, gauge, fee, and bribe addresses it decodes are the required inputs to everything else. Those reward contracts are per pool and cannot be derived — a claim naming the wrong one succeeds while transferring nothing, which is why the server asks for them rather than guessing.

The prepared actions cover v2 liquidity through the Router, gauge staking and emissions claims, veAERO locks, gauge votes, and voter fee, bribe, and rebase claims. Three protocol rules shape what is possible, and each is surfaced in the plan rather than discovered by paying gas: a veNFT votes once per weekly epoch and reverts on a second attempt, a vote replaces the entire allocation rather than adding to it, and staking an LP token into a gauge trades that position's trading fees for AERO emissions rather than adding to them.

`get_aerodrome_deployment` returns the contracts, every one derived on chain from the Voter outward rather than copied from Velodrome's published SDKs. That distinction matters more than it sounds: those SDKs carry Optimism addresses, and their position struct has drifted from the deployed Base lens by two fields, so decoding a live response with it silently misreads every later field instead of failing. Aerodrome is Base-only; Velodrome is the same codebase elsewhere and is not prepared here. Swaps stay with `get_quotes_with_plans`, which compares sources before anything executes, and concentrated Slipstream positions are readable today but not yet mintable.

## The execution plan boundary

This is the part worth understanding before building on it.

Preparation tools never return "a transaction to send" loosely — and they do not return the plan inline either. Every executable preparation returns an `execution_plan_reference`: an artifact-reference envelope naming where the server stored the plan body, an integrity block (the keccak256 of the exact stored bytes plus their byte count), and a summary carrying the plan's `chain_id`, sender, and step count for sanity checks. The stored body — a signer-neutral, ordered sequence of unsigned calls — is the canonical boundary between the MCP server and whatever signs.

The rules that keep the boundary safe:

- **Relay the reference, not the body.** The agent passes the envelope unchanged to the wallet, which fetches the body over HTTPS, recomputes the integrity digest, checks the byte count, and refuses a mismatch. The agent in between never fetches, restates, or reconstructs the plan itself.
- **No timestamps travel in the envelope.** A plan's validity is expressed by the deadline inside its calldata and enforced by the wallet's simulation against current chain state. An expired reference simply 404s on fetch, and the fix is to re-run the preparation for fresh state and calldata.
- **Bind the sender first.** Choose the signing account before preparing, and pass that exact address. After preparation, the envelope summary's `chain_id` and sender must match the wallet's observed chain and account — a mismatch invalidates the plan rather than being silently rewritten.
- **Let the wallet own execution.** Before signing, the wallet freshly validates the exact plan, simulates current chain state, prepares the transaction, and evaluates its current policy. It then presents any required review and submits — preserving step order (a plan may require atomic batching), following the plan's simulation-failure policy on reverts, and applying each step's bundled custom-error ABI when decoding failures. Simulation IDs and previews are short-lived handles, not durable authorization. An agent should not add a second confirmation on top.

Prepared on-chain reads travel the same way, as `read_calls_reference` envelopes whose stored body is an exact batch-call argument object. The full contract is published as the server's `ekubo://docs/execution-plan` resource.

## A typical swap

1. Resolve the tokens by symbol or address, and show the user the chains and addresses chosen.
2. Convert the user's amount to base units without floating-point arithmetic.
3. Once the user has decided to swap, request quotes in a single call with the sender and slippage tolerance. Every available source is returned — the server does not pick one — and each option already carries the execution plan that executes it, so the quote the user compared is the quote that executes. Individual provider failures are reported separately without invalidating the quotes that succeeded.
4. Choose an option and hand its `execution_plan_reference` to the wallet unchanged. The wallet fetches and verifies the plan body, then freshly simulates, prepares, and checks current policy before any signature; it presents required review and submits after authorization.
5. Re-quote only after an expiry, a revert, or a change to the request — never to "refresh" a plan already in hand, which would replace the quote the user approved.

For "swap my entire balance" requests there is an extra step: read the exact on-chain balance first, rather than trusting a displayed number. And for a purely indicative "what would I get" comparison, omit the sender and slippage — quotes come back with no calldata attached.

## Cross-chain transfers

When a request's destination chain differs from its origin, the same `get_quotes_with_plans` call goes out to three bridges instead of two same-chain aggregators: [Across](https://across.to/), [LayerZero](https://layerzero.network/)'s Value Transfer API, and [LI.FI](https://li.fi/). They come back as ordinary quote options, compared exactly the way an Ekubo quote is compared against a 0x one, and the server picks none of them. A provider that cannot serve the request says so in `unavailable_sources` without costing the others their quote.

They do not all price the same question. LayerZero prices an exact source amount only, so an exact-output bridge — "leave me with exactly 1,000 USDC on Arbitrum" — reports `unsupported_quote_type` for LayerZero and is served by Across and LI.FI, which price both directions.

The part worth building around is what happens after the plan is signed. A bridge is the one execution plan whose successful origin receipt does not mean the user has their funds, so a LayerZero or LI.FI option is not finished when the origin transaction confirms. `get_value_transfer_status` reports where the transfer has reached, keyed by that option's `source`:

| Source      | Lookup key                                               |
| ----------- | -------------------------------------------------------- |
| `layerzero` | The option's `provider_quote_id`, plus the origin hash   |
| `lifi`      | The origin transaction hash — a quote id is not accepted |

Poll it every fifteen to thirty seconds while `settled` is false and stop as soon as it is true; transfers settle in minutes, and the call draws on the same metered budget as a quote. A status of `UNKNOWN` or `NOT_FOUND` in the first moments after submission means the transfer has not been indexed yet, not that it was lost. On a settled LI.FI transfer, read `substatus` before reporting delivery: `REFUNDED` and `PARTIAL` are both filed under status `DONE`, and only one of those means the money arrived.

Across transfers execute the same way but are not tracked by this tool.

## Jurisdiction restrictions

Some assets may not be traded by some investors. Today the restriction policy covers Robinhood Chain, where Robinhood Stock Tokens are tokenised debt securities subject to issuer restrictions and applicable law. The server only informs: it does not know, infer or check the user's jurisdiction, never refuses a request on jurisdiction grounds, and does not read the connecting IP. Establishing the user's eligibility is the agent's job, and a wallet's signing policy is not a substitute for it.

Results that move a covered asset carry a `jurisdiction` object (policy `ekubo-token-jurisdictions-v2`, with its `policy_digest`): swap quotes and their plans, the swap phase of a ve(3,3) reinvestment, `prepare_twamm_order`, `prepare_auction_create`, `prepare_lp_position_deposit`, `prepare_fix_pool_price`, `prepare_oracle_capacity_expansion`, and `prepare_transfers` when it sends a Robinhood Stock Token or an unclassified ERC-20. Every asset is listed with its side, classification and provenance, so an empty `restricted_jurisdictions` list is explicit rather than missing. An asset on a covered chain that has not been classified is labeled `coverage: "unknown"` and `execution_hold: true` with null restriction lists; the metadata is not authoritative for it, and it must not be executed until it is classified.

This metadata describes assets, not the user. Before requesting signatures or submitting approvals or trades, the agent establishes the user's relevant jurisdiction and eligibility, including location, residence or entity incorporation, US-person status under Regulation S, any person for whose account or benefit the transaction is made, and issuer Prohibited Investor restrictions. It asks the user when these are not already known and never infers them from an IP address, the environment or the wallet. If required facts or asset-policy coverage are unknown, it does not proceed, and it does not proceed for a user in a listed jurisdiction.

Restrictions apply to buying and selling alike, and no blanket disposal exemption applies. A quote, execution plan, simulation or wallet approval is not permission to trade. Only the user or an authorized representative of the actual investor may give a factual attestation; an agent must not attest on their behalf, and a known prohibited fact cannot be overridden by one. Keep the attestation client-side: it is never sent to the quote API or to this server.

## Rate limits

The server is public and unauthenticated, so there is no API key to raise a quota against. Limits apply per caller, where a caller is one IPv4 address or one IPv6 /64. No fixed quota is guaranteed and the thresholds are not published, so an agent should react to what the server tells it rather than pace itself against a constant it has memorized.

The part worth designing around is that requests are not all counted the same. Four budgets run at once, and a rejection names the one you hit:

| Scope               | What it counts                                                                         |
| ------------------- | -------------------------------------------------------------------------------------- |
| `burst`             | Requests over a few seconds, across every endpoint                                     |
| `sustained`         | Requests over a minute, across every endpoint                                          |
| `tool_units`        | The weighted cost of tool calls over a minute                                          |
| `metered_providers` | Calls over a minute to the tools that buy quotes or recommendations from a third party |

`tool_units` is the one that catches integrators out. A tool call is charged by what it costs the server to answer, not as one request: `derive_pool_id` hashes a struct locally and costs nothing at all, an ordinary token or pool read is the unit of measure, and a call that fans out across several upstream requests or buys a firm quote costs several times that. Two clients making an identical number of calls per minute can get very different answers, and the cheapest way to stay inside the budget is usually to ask for more per call rather than to call more often.

`metered_providers` is deliberately a separate and much smaller budget rather than a share of the same one, because those calls spend real money with third parties. Sitting comfortably inside `tool_units` does not buy you headroom for quotes.

### When you are limited

A rejection is an HTTP `429` carrying a `Retry-After` header in seconds. Honor that header rather than retrying on a fixed interval.

When the rejected request was a single identified JSON-RPC call, the body is a JSON-RPC error as well, so a client can attach the refusal to the call that caused it rather than to the connection:

```json
{
  "jsonrpc": "2.0",
  "id": "your-request-id",
  "error": {
    "code": -32029,
    "message": "Tool budget for this minute is exhausted...",
    "data": {
      "reason": "rate_limited",
      "scope": "tool_units",
      "retry_after_seconds": 60
    }
  }
}
```

`data.scope` is worth branching on, because the four scopes do not all mean the same thing. `burst` and `sustained` say you are asking too fast, and waiting is a complete fix. `tool_units` and `metered_providers` say the work you asked for was expensive, and waiting alone will not help if you resume the same pattern afterwards.

Enforcement is approximate, and it is measured close to where your request lands rather than globally. A batch of simultaneous requests can slip through where the same requests sent one after another would not, so treat a `200` as permission for that call rather than as evidence that you are inside the budget.

### Staying inside the budget

Batch instead of iterating. `get_tokens` resolves up to 1,000 chain and address pairs in a single call and is charged once; the same thousand lookups issued individually are charged a thousand times. Where a tool offers a search or a filter, narrowing is far cheaper than paging the whole catalog and filtering client-side.

Reuse the quote you already hold. `get_quotes_with_plans` buys firm quotes from providers, and each option it returns already carries the execution plan that executes it. Re-quoting to refresh a plan you already have spends the metered budget a second time and replaces the quote the user approved. Re-quote after an expiry, a revert, or a change to the request, not on a timer.

Respect the freshness windows. Protocol data is cached upstream, and pool state, pool keys, and tick liquidity do not change on every request. The server publishes the specific intervals as `polling_guidance` alongside the rate limit contract; polling faster than those windows spends budget without producing fresher data.

### Request size

Independently of the budgets, a single request may not exceed the limits below, as published by server version 0.53.2. The live values are under `operational_semantics.rate_limit_contract.request_limits` at `GET https://mcp.ekubo.org/` and are authoritative if this table drifts.

| Limit                          | Value           | Rejection |
| ------------------------------ | --------------- | --------- |
| Body size                      | 2,097,152 bytes | `413`     |
| JSON-RPC messages per request  | 20              | `400`     |
| Combined tool cost per request | 40 units        | `400`     |

The cost ceiling refuses rather than trims: an over-budget request is rejected outright instead of being quietly served at a discount. No single tool call reaches the ceiling on its own, so in practice it only ever asks you to split a batch — and JSON-RPC batching was removed from the protocol in revision 2025-06-18 in any case.

### Reading the contract at runtime

Rather than hard-coding any of this, a client can read it. `GET https://mcp.ekubo.org/` returns the current contract under `operational_semantics.rate_limit_contract`, covering every scope name, the response format, and the request-size limits, and `https://mcp.ekubo.org/llms.txt` carries the same summary in prose. Those are authoritative if this page ever drifts from them.

## Notes

- Supported on EVM chains, including Robinhood Chain (chain ID **4663** — the L2, not the brokerage).
- The server is versioned and advertises `listChanged` for both tools and resources, so clients are notified when its surface changes.
- Underlying protocol data comes from the same public [Ekubo API](/api/) and [Quoter API](/api/#quoter) documented here, so results agree with the interface and with your own integrations.

Questions or problems? Ask in the [Discord](https://discord.ekubo.org).
