---
description: >-
  Build an LP bot on the Ekubo MCP server: list and monitor Ekubo and Uniswap
  v3/v4 positions with fresh on-chain reads, and prepare fee collection and
  withdrawal plans that a wallet or your own signer executes
title: "Manage LP positions with the MCP server"
---

The [Ekubo MCP server](/products/mcp-server/) can do the read and preparation work of a liquidity-management bot for **Ekubo positions and Uniswap v3 and v4 positions**. It lists positions, hands you exact on-chain reads for their current liquidity, principal and fees, and prepares fee-collection and withdrawal transactions. It never signs or sends anything: reads run on your RPC, and prepared transactions go to a wallet, or to your own signer, which simulates them first.

This guide maps each bot task to the tools that do it, explains what each read and plan contains, and ends with a script that monitors a real owner's positions and prepares, without sending, every fee collection and withdrawal.

## Scope

| Item        | Covered here                                                                                                                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ekubo       | Standard positions on the EVM chains the server indexes. Pass `chain_id` to `get_positions_by_owner` to restrict the list to one chain                                                                                   |
| Uniswap     | v3 and v4 positions on Ethereum (1), Optimism (10), Unichain (130), Robinhood Chain (4663), Base (8453) and Arbitrum (42161). `get_uniswap_deployments` returns each chain's position managers                           |
| Endpoint    | `https://mcp.ekubo.org/mcp`, which serves both the Ekubo and the Uniswap tools                                                                                                                                           |
| Server      | Observed on server version `0.65.0`, tool catalog revision `2026-12-05.stonx-lp-withdraw`. The live catalog at [`https://mcp.ekubo.org/tools`](https://mcp.ekubo.org/tools) is authoritative where this page has drifted |
| Not covered | Opening positions, rebalancing, and Uniswap v2. The server has tools for these (`prepare_lp_position_deposit`, `prepare_uniswap_v3_add_liquidity` and others), and they follow the same read-then-prepare pattern        |

## Which tool does what

| Task                           | Ekubo                                                                                                                       | Uniswap v3                                                                  | Uniswap v4                                                                        |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Find an owner's positions      | `get_positions_by_owner`                                                                                                    | `prepare_uniswap_reads` with `owner` and `owner_indices`                    | Not enumerable: take token IDs from your own records or the NFT's `Transfer` logs |
| Read current state             | The `current_state_reads` that `get_positions_by_owner` returns, or `get_position` for one position with history and prices | `prepare_uniswap_reads` with `token_ids`                                    | `prepare_uniswap_reads` with `token_ids`, then `decode_uniswap_v4_position_info`  |
| Collect fees, keep liquidity   | `prepare_lp_position_earnings_claim`                                                                                        | `prepare_uniswap_v3_collect_fees`                                           | `prepare_uniswap_v4_collect_fees`                                                 |
| Withdraw some or all liquidity | `prepare_lp_position_withdraw` (up to 100 positions per plan; also collects fees)                                           | `prepare_uniswap_v3_remove_liquidity` (also collects fees; `burn` optional) | `prepare_uniswap_v4_remove_liquidity` (also takes fees; `burn` optional)          |

Every `prepare_uniswap_reads` and Ekubo state read returns a `read_calls_reference`, and every `prepare_*` transaction tool returns an `execution_plan_reference`. The next two sections explain what to do with each.

## Reads: run them on your RPC

Indexed data, such as the `liquidity` and `pool_state` in `get_positions_by_owner`, is for discovery and can lag the chain. Before acting, run the position's state read, which reads the chain at the `pending` block.

A `read_calls_reference` is an envelope with a `url`, a byte count, and a keccak256 `integrity` hash. The body at the URL is JSON:

```json
{ "chain_id": "1", "block_parameter": "pending", "calls": [{ "id": "...", "to": "0x...", "data": "0x...", "decode": { ... } }] }
```

Each call is an `eth_call`. Its `decode` block carries the ABI to decode the result with, and for a Multicall3 aggregate, the ABI of each inner result and whether it must succeed. If your agent uses a wallet that accepts read bundles, such as [Ekubo Wallet](/wallet/), pass it the envelope unchanged and it does all of this. Otherwise fetch the body, check its length and keccak256 against the envelope, run each call on your own RPC, and decode locally. The body expires after a while; a 404 means you should call the tool again.

**Ekubo.** Each position in `get_positions_by_owner` has a `current_state` object whose `state_call_id` is the `id` of its call in the read. That call returns two inner results: `getPositionFeesAndLiquidity`, which is `(liquidity, principal0, principal1, fees0, fees1)`, and `ownerOf`. Compare the owner with `current_state.expected_owner` to catch positions that moved since they were indexed. Use `current_state.token_id` and `current_state.positions_address` in later calls.

`fees0` and `fees1` are the fees accrued **before** the protocol fee that the Positions manager takes when fees are collected. On the canonical managers that is currently 10%, so a claim pays out 90% of them. It is configurable; read `SWAP_PROTOCOL_FEE_X64()` on the manager, a fraction of 2^64. There is no withdrawal fee on principal. For TWAMM pools the read first runs `lockAndExecuteVirtualOrders` inside the same aggregate, so principal and fees are current. Run it only as an `eth_call`, never as a transaction.

For a single position, `get_position` returns the same read plus NFT metadata, position history, active incentive campaigns and token USD prices. The server's `ekubo://docs/lp-position-workflow` resource explains how to turn those into USD values and fee APR.

**Uniswap v3.** `prepare_uniswap_reads` always requires `token0` and `token1`, because the bundle also reads that pair's pool and fee tier. To list positions, call it with `owner` to read `nft_balance`, then with `owner_indices` (up to 30 per call) to read `token_at:<index>` IDs, then with `token_ids` to read `position:<id>` and `owner:<id>`. A `position` result is the position manager's `positions(id)` tuple: nonce, operator, token0, token1, fee, tickLower, tickUpper, liquidity, fee growth, and tokensOwed0/1. The tokensOwed amounts include only fees checkpointed at the last liquidity change, so they are usually lower than what a collect pays. Simulate the collect plan to see the real figure, as the example does. Before preparing anything, call `prepare_uniswap_reads` again with the position's own `token0`, `token1` and `fee` if you want to check its pool.

**Uniswap v4.** v4 position NFTs are not enumerable, so you need their token IDs. With `token_ids`, the read returns `owner:<id>`, `getPoolAndPositionInfo:<id>` (the pool key and a packed info word), and `getPositionLiquidity:<id>`. `decode_uniswap_v4_position_info` turns the info word into tick bounds. The v4 preparation tools need the full pool ID, which is `keccak256(abi.encode(currency0, currency1, fee, tickSpacing, hooks))` of the returned key.

## Plans: hand them to a wallet, or simulate and send them yourself

Each `prepare_*` tool returns an `execution_plan_reference` envelope of the same form. Its body is an ordered list of unsigned transactions (`ordered_steps[].transaction` with `chain_id`, `from`, `to`, `data` and `value`). `from` is the `sender` you passed, so prepare with the account that will sign.

- **With a wallet MCP** such as Ekubo Wallet, pass the envelope unchanged. The wallet fetches and verifies the plan, simulates it, applies its policy, and asks for authorization.
- **With your own signer**, fetch the body, verify its length and keccak256, simulate every step against current state, and send the steps in order from `sender`. A plan whose `required_capabilities` includes `atomic_batch` must be sent as one atomic batch.

Never edit a plan's calldata. If the position changed, or a plan expired or reverted, call the tool again. The [execution plan boundary](/products/mcp-server/#the-execution-plan-boundary) has the full rules.

### What each plan does

| Tool                                  | Contract call                                                                                                          | Protection                                                                                                                                                                                                                                                                                |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prepare_lp_position_earnings_claim`  | `collectFees` on the Ekubo Positions manager                                                                           | Fees only; liquidity and the NFT stay. `recipient` defaults to the sender                                                                                                                                                                                                                 |
| `prepare_lp_position_withdraw`        | `withdraw` on the Ekubo Positions manager, collecting fees                                                             | Request no more `liquidity` than the state read returned. The contract takes **no minimum amounts and no deadline**: you receive whatever the liquidity is worth at the block that includes it, so check amounts in the simulation, and consider private submission for large withdrawals |
| `prepare_uniswap_v3_collect_fees`     | `collect` on the NonfungiblePositionManager                                                                            | No on-chain deadline; prepare again just before sending. `unwrap_native` pays WETH out as ETH                                                                                                                                                                                             |
| `prepare_uniswap_v3_remove_liquidity` | `decreaseLiquidity` and `collect`, optionally `burn`                                                                   | `amount0_min`, `amount1_min` and `deadline` are enforced on chain                                                                                                                                                                                                                         |
| `prepare_uniswap_v4_collect_fees`     | `modifyLiquidities` with a zero liquidity decrease, taking both currencies                                             | Pool key and hook data must match the position                                                                                                                                                                                                                                            |
| `prepare_uniswap_v4_remove_liquidity` | `modifyLiquidities` decreasing liquidity and taking both currencies, or burning with `burn: true` and `liquidity: "0"` | `amount0_min`, `amount1_min` and `deadline` enforced on chain                                                                                                                                                                                                                             |

## Run the example

The script lists an owner's Ekubo positions and Uniswap v3 positions on Ethereum, plus any Uniswap v4 token IDs you pass. For one position of each kind it prints the current state and prepares a fee collection and a half withdrawal. It never sends: it fetches each plan, verifies it, and dry-runs it with `eth_simulateV1`, printing the ERC-20 and native ETH amounts the owner would receive (native ETH appears as `0xeeee…eeee`). It needs no wallet, key or API key; preparing a plan for an address does not require controlling it.

You need Node.js 20 or later and an RPC endpoint that supports `eth_simulateV1`, such as the public `https://ethereum-rpc.publicnode.com`. In an empty directory:

```sh
npm init -y
npm pkg set type=module
npm install @modelcontextprotocol/sdk@1.32.2 viem@2.58.10
```

Save this as `lp-positions.mjs`:

```js
// Monitor an owner's Ekubo and Uniswap v3/v4 positions through the Ekubo MCP
// server and prepare (never send) fee collection and withdrawal plans.
// Usage: node lp-positions.mjs <owner> [uniswapV4TokenId ...]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  decodeFunctionResult,
  getAddress,
  keccak256,
  encodeAbiParameters,
  toHex,
} from "viem";

const CHAIN_ID = "1";
const RPC_URL = "https://ethereum-rpc.publicnode.com";
const [owner, ...v4TokenIds] = process.argv
  .slice(2)
  .map((a, i) => (i === 0 ? getAddress(a) : a));

const mcp = new Client({ name: "lp-positions", version: "1.0.0" });
await mcp.connect(
  new StreamableHTTPClientTransport(new URL("https://mcp.ekubo.org/mcp")),
);
async function tool(name, args) {
  const result = await mcp.callTool({ name, arguments: args });
  if (result.isError) throw new Error(`${name}: ${result.content?.[0]?.text}`);
  return result.structuredContent;
}

async function rpc(method, params) {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const { result, error } = await res.json();
  if (error) throw new Error(`${method}: ${error.message}`);
  return result;
}

// Fetch a stored artifact (read bundle or execution plan) and check it against
// the integrity block in its reference before trusting a byte of it.
async function fetchArtifact(ref) {
  const bytes = new Uint8Array(await (await fetch(ref.url)).arrayBuffer());
  if (bytes.length !== ref.bytes || keccak256(bytes) !== ref.integrity.value) {
    throw new Error("artifact failed its integrity check");
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

// Run a read bundle with eth_call on your own RPC and decode it with the ABIs
// it carries. Results are keyed by each call's id.
async function runReads(ref) {
  const bundle = await fetchArtifact(ref);
  const out = {};
  for (const call of bundle.calls) {
    const data = await rpc("eth_call", [
      { to: call.to, data: call.data },
      bundle.block_parameter,
    ]);
    const { abi, function_name, kind, results } = call.decode;
    let value = decodeFunctionResult({
      abi,
      functionName: function_name,
      data,
    });
    if (kind === "multicall3") {
      value = value.map(({ success, returnData }, i) => {
        const spec = results.find((r) => r.index === i);
        if (!success && spec.required_success)
          throw new Error(`${call.id}[${i}] reverted`);
        const fn =
          spec.decode.function_name ??
          spec.decode.abi.find((a) => a.type === "function").name;
        return decodeFunctionResult({
          abi: spec.decode.abi,
          functionName: fn,
          data: returnData,
        });
      });
    }
    out[call.id] = value;
  }
  return out;
}

// Dry-run every step of a prepared plan in one simulated block and total what
// the owner would receive. traceTransfers reports native ETH as token 0xeeee...
// A bot that signs for itself does this before sending; a wallet MCP does it for you.
const TRANSFER =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
async function simulate(prepared) {
  const plan = await fetchArtifact(prepared.execution_plan_reference);
  const calls = plan.ordered_steps.map(({ transaction: t }) => ({
    from: t.from,
    to: t.to,
    input: t.data,
    value: toHex(BigInt(t.value)),
  }));
  const [block] = await rpc("eth_simulateV1", [
    { blockStateCalls: [{ calls }], traceTransfers: true },
    "latest",
  ]);
  const received = {};
  for (const call of block.calls) {
    if (call.status !== "0x1")
      return { reverted: call.error?.data ?? call.returnData };
    for (const log of call.logs) {
      if (log.topics[0] !== TRANSFER || log.topics.length !== 3) continue;
      if (getAddress(`0x${log.topics[2].slice(26)}`) !== owner) continue;
      received[log.address] = (received[log.address] ?? 0n) + BigInt(log.data);
    }
  }
  return received;
}

const deadline = String(Math.floor(Date.now() / 1000) + 1200);

// --- Ekubo positions --------------------------------------------------------
const ekubo = await tool("get_positions_by_owner", {
  owner,
  chain_id: CHAIN_ID,
  state: "opened",
  page_size: 50,
  page: 1,
});
for (const { read_calls_reference } of ekubo.current_state_reads) {
  const state = await runReads(read_calls_reference);
  for (const { current_state: p } of ekubo.positions) {
    const [[liquidity, principal0, principal1, fees0, fees1], currentOwner] =
      state[p.state_call_id];
    if (currentOwner !== p.expected_owner) continue; // moved since indexing
    console.log("ekubo", p.token_id, {
      liquidity,
      principal0,
      principal1,
      fees0,
      fees1,
    });

    if (fees0 + fees1 > 0n) {
      const claim = await tool("prepare_lp_position_earnings_claim", {
        chain_id: CHAIN_ID,
        sender: owner,
        positions_address: p.positions_address,
        token_id: p.token_id,
      });
      console.log("  collect fees:", await simulate(claim));
    }
    const withdraw = await tool("prepare_lp_position_withdraw", {
      chain_id: CHAIN_ID,
      sender: owner,
      withdrawals: [
        {
          positions_address: p.positions_address,
          token_id: p.token_id,
          liquidity: String(liquidity / 2n),
        },
      ],
    });
    console.log("  withdraw half:", await simulate(withdraw));
    break; // one position is enough for the example
  }
}

// --- Uniswap v3 positions ---------------------------------------------------
// token0/token1/fee only select which pool the bundle also reads; enumeration
// and position reads do not depend on them.
const WETH = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const v3Args = {
  chain_id: CHAIN_ID,
  version: "v3",
  token0: USDC,
  token1: WETH,
  fee: 500,
  owner,
};
const count = (
  await runReads(
    (await tool("prepare_uniswap_reads", v3Args)).read_calls_reference,
  )
).nft_balance;
const indices = [...Array(Math.min(Number(count), 30)).keys()].map(String);
const ids = Object.entries(
  await runReads(
    (await tool("prepare_uniswap_reads", { ...v3Args, owner_indices: indices }))
      .read_calls_reference,
  ),
)
  .filter(([k]) => k.startsWith("token_at:"))
  .map(([, id]) => String(id));

if (ids.length) {
  const reads = await runReads(
    (
      await tool("prepare_uniswap_reads", {
        ...v3Args,
        token_ids: ids.slice(0, 30),
      })
    ).read_calls_reference,
  );
  for (const id of ids) {
    const [, , token0, token1, fee, tickLower, tickUpper, liquidity] =
      reads[`position:${id}`];
    if (liquidity === 0n) continue;
    console.log("uniswap v3", id, {
      token0,
      token1,
      fee,
      tickLower,
      tickUpper,
      liquidity,
    });
    const collect = await tool("prepare_uniswap_v3_collect_fees", {
      chain_id: CHAIN_ID,
      sender: owner,
      deadline,
      token0,
      token1,
      token_id: id,
    });
    console.log("  collect fees:", await simulate(collect));
    const remove = await tool("prepare_uniswap_v3_remove_liquidity", {
      chain_id: CHAIN_ID,
      sender: owner,
      deadline,
      token0,
      token1,
      token_id: id,
      liquidity: String(liquidity / 2n),
      amount0_min: "0",
      amount1_min: "0", // set real minima in production
    });
    console.log("  remove half:", await simulate(remove));
    break;
  }
}

// --- Uniswap v4 positions (token IDs must be known: v4 NFTs are not enumerable) ---
for (const id of v4TokenIds) {
  const reads = await runReads(
    (
      await tool("prepare_uniswap_reads", {
        chain_id: CHAIN_ID,
        version: "v4",
        token0: "0x0000000000000000000000000000000000000000",
        token1: USDC,
        token_ids: [id],
      })
    ).read_calls_reference,
  );
  if (reads[`owner:${id}`] !== owner) continue;
  const [key, info] = reads[`getPoolAndPositionInfo:${id}`];
  const liquidity = reads[`getPositionLiquidity:${id}`];
  const { tick_lower, tick_upper } = await tool(
    "decode_uniswap_v4_position_info",
    { info: String(info) },
  );
  const poolId = keccak256(
    encodeAbiParameters(
      [
        { type: "address" },
        { type: "address" },
        { type: "uint24" },
        { type: "int24" },
        { type: "address" },
      ],
      [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks],
    ),
  );
  console.log("uniswap v4", id, { poolId, tick_lower, tick_upper, liquidity });
  const poolArgs = {
    chain_id: CHAIN_ID,
    sender: owner,
    deadline,
    pool_id: poolId,
    token0: key.currency0,
    token1: key.currency1,
    fee: key.fee,
    tick_spacing: key.tickSpacing,
    hooks: key.hooks,
    token_id: id,
  };
  console.log(
    "  collect fees:",
    await simulate(await tool("prepare_uniswap_v4_collect_fees", poolArgs)),
  );
  const remove = await tool("prepare_uniswap_v4_remove_liquidity", {
    ...poolArgs,
    liquidity: String(liquidity / 2n),
    amount0_min: "0",
    amount1_min: "0", // set real minima in production
  });
  console.log("  remove half:", await simulate(remove));
}

await mcp.close();
```

Run it with an owner address and, optionally, Uniswap v4 token IDs it holds:

```sh
node lp-positions.mjs <owner> [v4TokenId ...]
```

On 9 December 2026, for one owner with an Ekubo ETH/USDC position and another with Uniswap v3 and v4 positions, it printed:

```text
ekubo 51041381956054779849449095051437714222012387091345817163408971499746490091341 {
  liquidity: 360830046128954n,
  principal0: 415086065679695353n,
  principal1: 999558088n,
  fees0: 671797787476698n,
  fees1: 963331n
}
  collect fees: {
  '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee': 604618008729028n,
  '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': 866997n
}
  withdraw half: {
  '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee': 208147650848576704n,
  '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': 500646041n
}
uniswap v3 1384158 {
  token0: '0x514910771AF9Ca656af840dff83E8264EcF986CA',
  token1: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
  fee: 500,
  tickLower: -53600,
  tickUpper: -52120,
  liquidity: 2179804734467886946n
}
  collect fees: {
  '0x514910771af9ca656af840dff83e8264ecf986ca': 101340789597030590n,
  '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2': 511025762358574n
}
  remove half: {
  '0x514910771af9ca656af840dff83e8264ecf986ca': 833251537328789076n,
  '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2': 2449063703956684n
}
uniswap v4 550497 {
  poolId: '0x83974e59e6fe57a43accc2bbf32ad7063cb2c80ada40ef517a7f5319b0fa6baa',
  tick_lower: 72300,
  tick_upper: 77100,
  liquidity: 59386126885715855078n
}
  collect fees: {}
  remove half: {
  '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee': 13353125361149057n,
  '0xd9fcd98c322942075a5c3860693e9f4f03aae07b': 269999999999999993671n
}
```

Three things to notice. The Ekubo claim pays exactly 90% of `fees0` and `fees1`, which is the protocol fee described above. The Uniswap v3 collect pays fees although the position's tokensOwed fields were zero, because fees had not been checkpointed. And the v4 position had no uncollected fees, so its collection would transfer nothing.

## Sources

Tool names, inputs and descriptions from the live catalog at [`https://mcp.ekubo.org/tools`](https://mcp.ekubo.org/tools) (server `0.65.0`) and its `ekubo://docs/lp-position-workflow` and `ekubo://docs/execution-plan` resources. Every tool on this page was called against Ethereum on 9 December 2026 and its plans simulated from the owning account. Ekubo Positions behavior from [`BasePositions.sol`](https://github.com/EkuboProtocol/evm-contracts/blob/v3.1.1/src/base/BasePositions.sol) and [`Positions.sol`](https://github.com/EkuboProtocol/evm-contracts/blob/v3.1.1/src/Positions.sol) at `v3.1.1`, and the protocol fee from `SWAP_PROTOCOL_FEE_X64()` on Ethereum's Positions manager.
