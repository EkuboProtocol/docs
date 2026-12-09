---
description: >-
  The different ways to integrate Ekubo Protocol, and production integrations
  you can use as reference implementations
title: "Integrating Ekubo"
---

There are several ways to integrate Ekubo, depending on what you're building.

## Swap on-chain from a smart contract

Every interaction with Ekubo goes through the Core singleton's [`lock` callback pattern](/concepts/architecture/): call `lock`, receive a callback, perform swaps and settle net token amounts at the end. See [Swapping](/integration-guides/swapping/) for the flow. On EVM, production swaps go through the gas-optimized [Yul Router](https://github.com/EkuboProtocol/yul-router) with routes encoded by [`@ekubo/yul-router-sdk`](https://www.npmjs.com/package/@ekubo/yul-router-sdk); the Router contracts ([Starknet](https://github.com/EkuboProtocol/starknet-contracts/blob/v5.0.3/src/router.cairo), [EVM](https://github.com/EkuboProtocol/evm-contracts/blob/v3.2.0/src/Router.sol)) are reference implementations for building your own.

## Quote Ekubo liquidity off-chain (aggregators, solvers)

To route trades through Ekubo pools you need to simulate swaps off-chain. The easiest path is the [Quoter API](/api/#quoter), which returns block-pinned split routes ready to execute. To compute quotes yourself, use the [SDKs](/integration-guides/sdks/) — the Rust SDK implements every pool type and extension — or see [Price representation](/reference/price-representation/) and [Pool math](/reference/pool-math/) to implement the math directly. Remember that pools with [extensions](/concepts/extensions/) can modify swap behavior; see the [Aggregators guide](/integration-guides/aggregators/) for how to handle them safely.

## Sell or buy gradually with TWAMM orders

To sell or buy a token over hours, days or months as one on-chain order, use Ekubo's TWAMM. [TWAMM orders on EVM](/integration-guides/twamm-orders/) covers placing, collecting from and cancelling orders through the Orders contract, the valid time grid and native ETH, with a runnable simulation.

## Embed swap or add liquidity in your site

The [Ekubo widget](/integration-guides/embedding/) puts the swap or add-liquidity flow for one pool on your page, inside an iframe that uses your page's wallet connection.

## Index Ekubo data

The open source [indexer](https://github.com/EkuboProtocol/indexer) ingests Ekubo events on any supported chain into Postgres — it is the same code that powers the [Ekubo API](/api/). Run your own instance for low-latency or high-volume needs.

## Connect an AI agent

The public [MCP server](/products/mcp-server/) at `mcp.ekubo.org` exposes quoting, pool and position data, and unsigned execution plans to any MCP-capable agent. [Compare swap quotes with an AI agent](/integration-guides/compare-swap-quotes-with-an-agent/) walks through token resolution, base units, and a read-only quote comparison with a runnable script. [Manage LP positions with the MCP server](/integration-guides/manage-lp-positions-with-mcp/) covers the LP-bot workflow, monitoring and preparing fee collection and withdrawals for Ekubo and Uniswap v3/v4 positions.

## Move from Uniswap v3

[Migrating from Uniswap v3](/integration-guides/migrating-from-uniswap-v3/) maps pool identity, ticks, fees, quoting, extensions, and licensing to Ekubo on EVM chains, and reads the same market from both protocols.

For AI-assisted smart contract development, see [AI tools for developers](/integration-guides/ai-tools/): reuse our extension-authoring skill and build EVM extensions around periphery contracts, forwarding, and Core saved balances.

## Provide exclusive, quoted liquidity

Market makers can run RFQ-style pools where each swap is signed off-chain with its own fee and bounds, while still settling in Ekubo Core — see [Signed exclusive swaps](/integration-guides/signed-exclusive-swaps/).

## SDKs

[`ekubo_sdk`](https://crates.io/crates/ekubo_sdk) (Rust) computes quotes across every pool type; [`@ekubo/sdk`](https://www.npmjs.com/package/@ekubo/sdk) provides pool math in TypeScript; [`@ekubo/yul-router-sdk`](https://www.npmjs.com/package/@ekubo/yul-router-sdk) encodes swap routes for EVM execution. See [SDKs](/integration-guides/sdks/).

## Reference integrations

Production integrations of Ekubo you can use as working examples:

| Integration                                                             | Language   | What it shows                                                       | Ekubo code                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [KyberSwap dex-lib](https://github.com/EkuboProtocol/kyberswap-dex-lib) | Go         | Aggregator pool discovery, state tracking, and swap simulation      | [`pkg/liquidity-source/ekubo`](https://github.com/EkuboProtocol/kyberswap-dex-lib/tree/main/pkg/liquidity-source/ekubo)                                                                                                                                                                        |
| [ParaSwap dex-lib](https://github.com/EkuboProtocol/paraswap-dex-lib)   | TypeScript | Aggregator integration with on-chain quoting and event-based state  | [`src/dex/ekubo`](https://github.com/EkuboProtocol/paraswap-dex-lib/tree/master/src/dex/ekubo)                                                                                                                                                                                                 |
| [Tycho](https://github.com/EkuboProtocol/tycho)                         | Rust       | Substreams-based indexing and off-chain swap simulation of Ekubo V3 | [`protocols/substreams/ethereum-ekubo-v3`](https://github.com/EkuboProtocol/tycho/tree/main/protocols/substreams/ethereum-ekubo-v3), [`crates/tycho-simulation/src/evm/protocol/ekubo_v3`](https://github.com/EkuboProtocol/tycho/tree/main/crates/tycho-simulation/src/evm/protocol/ekubo_v3) |

Questions about an integration? Ask in the [Ekubo Discord](https://discord.ekubo.org).
