---
description: >-
  Libraries for computing Ekubo quotes, working with pool math, and encoding
  swap routes
title: "SDKs"
---

Ekubo publishes three libraries. All of them implement the same protocol math, so quotes computed off-chain match on-chain execution exactly.

| Package                                                                        | Language   | Use it for                                                   |
| ------------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------ |
| [`ekubo_sdk`](https://crates.io/crates/ekubo_sdk)                              | Rust       | Computing quotes and simulating swaps across every pool type |
| [`@ekubo/sdk`](https://www.npmjs.com/package/@ekubo/sdk)                       | TypeScript | Pool math, tick and price conversions, pool key encoding     |
| [`@ekubo/yul-router-sdk`](https://www.npmjs.com/package/@ekubo/yul-router-sdk) | TypeScript | Encoding swap routes for execution on EVM chains             |

All three cover both Starknet and EVM deployments where the underlying math is shared.

## Rust: `ekubo_sdk`

The [Rust SDK](https://github.com/EkuboProtocol/rust-sdk) is the most complete implementation — it is what powers Ekubo's own routing. It exists primarily to **compute quotes** from Ekubo pools, plus the supporting protocol math.

```toml
[dependencies]
ekubo_sdk = { version = "3.2", features = ["evm"] }
```

The crate is `no_std`-compatible, which makes it usable in constrained environments. Select what you need with feature flags:

| Feature                    | Effect                                                                      |
| -------------------------- | --------------------------------------------------------------------------- |
| `std` (default) / `no_std` | Standard library or `libm`-backed math; exactly one must be enabled         |
| `evm`                      | EVM types via `alloy-primitives` (v1 by default; `evm-alloy-0_6` pins v0.6) |
| `starknet`                 | Starknet felt types via `starknet-types-core`                               |
| `serde`                    | Serialization for the protocol types                                        |

Three modules:

- **`math`** — tick and sqrt-ratio conversions, swap step computation, deltas, fixed-point helpers, and TWAMM math
- **`quoting`** — the quoting engine: a `Pool` trait with a `quote` method, `QuoteParams` / `Quote` / `TokenAmount` types, and `PoolKey` / `PoolConfig` / `Tick` definitions
- **`chain`** — the EVM and Starknet type mappings

The `quoting::pools` module implements every pool type and extension so that off-chain quotes account for extension behavior: `concentrated`, `full_range`, `stableswap`, `limit_order`, `mev_capture`, `twamm`, `oracle`, `ve33`, `spline`, and `boosted_fees` variants. This is the practical reason to prefer the Rust SDK for routing — replicating extension behavior by hand is where most integrations go wrong (see [Aggregators](/integration-guides/aggregators/)).

## TypeScript: `@ekubo/sdk`

```sh
npm install @ekubo/sdk
```

Shared math and protocol encoding utilities, with **no runtime dependencies**. It covers the pieces most integrations need in a browser or Node environment:

- **Tick and price math** — conversions between ticks, sqrt ratios, and prices for both chains (see [Price representation](/reference/price-representation/))
- **Liquidity math** — `maxLiquidityForTokenAmounts`, `liquidityToAmountBase` / `liquidityToAmountQuote`, `amountsFromSpecifiedAmount`, and the `amount0Delta` / `amount1Delta` primitives for sizing positions
- **Swap math** — `computeStep`, `computeFee`, `amountBeforeFee`, `nextSqrtRatioFromAmount0` / `nextSqrtRatioFromAmount1`
- **TWAMM math** — `calculateNextSqrtRatio` for [DCA](/user-guides/dollar-cost-average-orders/) pools
- **Pool key and protocol encoding** for EVM
- **Chain constants** — `EVM_MIN_TICK` / `EVM_MAX_TICK` (±88,722,835), `EVM_MAX_TICK_SPACING`, `EVM_MIN_SQRT_RATIO` / `EVM_MAX_SQRT_RATIO`, and the Starknet equivalents (±88,722,883)

### Production use

The `0.0.x` version number means the package's API is not frozen, not that its math is experimental. `@ekubo/sdk@0.0.10` is the version that the [Ekubo interface](https://ekubo.org) and the [Ekubo MCP server](/products/mcp-server/) pin exactly, and the [Ekubo API](/api/) depends on it. It was downloaded about 25,800 times from npm in the 30 days to 8 December 2026. It has no runtime dependencies and is MIT licensed.

In practice:

- **Pin an exact version** (`npm install --save-exact @ekubo/sdk@0.0.10`). A later `0.0.x` release may rename or change functions without a major-version bump.
- **You do not need it to find a route.** The [Quoter API](/api/#quoter) selects pools and splits for you on EVM chains and on Starknet (chain ID `23448594291968334`) and returns the route to execute. Use the SDK when you need the math yourself, for example to size a position or check a price.
- **TWAMM order IDs:** in `0.0.10`, `deriveEvmTwammOrderTokenId` returns only the upper 128 bits of the hash, which does not match the IDs the deployed Orders managers mint. Compute the full `uint256` as described in [TWAMM orders on EVM](/integration-guides/twamm-orders/#order-ids).

## TypeScript: `@ekubo/yul-router-sdk`

```sh
npm install @ekubo/yul-router-sdk
```

Encodes calldata for the [Yul Router](/integration-guides/yul-router/), the router used for Ekubo swaps on EVM chains. Use it to turn a route — typically one returned by the [Quoter API](/api/#quoter) — into a transaction. See the [Yul Router guide](/integration-guides/yul-router/) for the full surface and worked examples.
