---
description: >-
  Place, read, collect from, and cancel Ekubo TWAMM (DCA) orders on EVM chains
  from code: the Orders contract, the order key, the valid time grid, native
  ETH, and a runnable simulation of the whole order lifecycle
title: "TWAMM orders on EVM"
---

An Ekubo TWAMM order sells one token for another at a constant rate between a start and an end time, against a single TWAMM pool. This guide covers everything code needs to manage such an order on an EVM chain: which contract to call, how to build the order key, which start and end times the contracts accept, how native ETH is paid and refunded, and how to read, collect from, and cancel an order. It ends with a script that simulates an order's whole life against live Ethereum state without signing or sending anything.

For how the mechanism works and when a TWAP order elsewhere fits better, see [TWAMM and TWAP orders](/comparisons/twamm-and-twap-orders/). For the app flow, see [Dollar-cost average orders](/user-guides/dollar-cost-average-orders/).

## Contracts

Orders are managed by the **Orders** contract, an ERC-721: each NFT can hold one or more orders, and whoever owns or is approved for the NFT controls them. Its address depends on the chain's manager generation, so read it from [Position and order managers](/reference/contracts/evm-v3/#position-and-order-managers) (on Ethereum it is `0x3325428adB409c239E88ca472F50b0efe00E98B4`). The **TWAMM** extension, which holds the pools orders execute against, has the same address on every chain: `0xd47f1B1eDCfEaBb08F6eBd8FC337c27E636C75BA`.

| Function ([`Orders.sol`][orders])                                                       | What it does                                                                                                                       |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `mint(bytes32 salt) → id`                                                               | Mints an empty order NFT with a predictable ID (see [Order IDs](#order-ids))                                                       |
| `increaseSellAmount(id, orderKey, uint128 amount, uint112 maxSaleRate) → saleRate`      | Adds `amount` of the sell token to the order and returns the sale rate it adds                                                     |
| `mintAndIncreaseSellAmount(orderKey, uint112 amount, uint112 maxSaleRate) → (id, rate)` | Both in one call, with a pseudo-random ID                                                                                          |
| `collectProceeds(id, orderKey[, recipient]) → proceeds`                                 | Withdraws everything the order has bought so far                                                                                   |
| `decreaseSaleRate(id, orderKey, uint112 saleRateDecrease[, recipient]) → refund`        | Lowers the sale rate and refunds the unsold amount it covered; the full rate cancels the order                                     |
| `executeVirtualOrdersAndGetCurrentOrderInfo(id, orderKey)`                              | Brings the pool up to date and returns `saleRate`, `amountSold`, `remainingSellAmount`, `purchasedAmount`. Call it with `eth_call` |
| `multicall(bytes[])`, `refundNativeToken()`                                             | Batch several calls in one transaction; send the contract's ETH balance to the caller                                              |

Without a `recipient`, proceeds and refunds go to the caller.

## The order key

Every call names its order with an `OrderKey`:

```solidity
struct OrderKey {
    address token0;  // the lower of the two token addresses
    address token1;  // the higher
    bytes32 config;  // fee, direction, start time and end time
}
```

`config` packs four fields ([`orderConfig.sol`][orderconfig]), from the most significant byte down:

| Bytes | Field       | Value                                                                            |
| ----- | ----------- | -------------------------------------------------------------------------------- |
| 0–7   | `fee`       | The TWAMM pool's fee as a 0.64 fixed-point fraction (0.3% = `55340232221128654`) |
| 8     | `isToken1`  | `1` if the order **sells** token1, `0` if it sells token0                        |
| 9–15  | zero        |                                                                                  |
| 16–23 | `startTime` | Unix seconds                                                                     |
| 24–31 | `endTime`   | Unix seconds                                                                     |

In code: `config = fee << 192 | isToken1 << 184 | startTime << 64 | endTime`.

The order executes against the pool with the same two tokens, the same fee, and the TWAMM extension. TWAMM pools are full range only. To find one, call `GET /pair/{chainId}/{tokenA}/{tokenB}/pools` on the [Ekubo API](/api/) and keep the pools whose `extension` is the TWAMM address. The API returns addresses and fees as decimal strings, so compare them as integers. If no pool exists for the pair and fee, placing an order reverts with `PoolNotInitialized()`.

## Valid start and end times

Start and end times sit on a grid whose spacing grows with distance from the current block time. A time `d` seconds in the future is valid only if it is a multiple of the step for that distance ([`time.sol`][time]):

| Distance from now (`d`)             | Step (time must be a multiple of) |
| ----------------------------------- | --------------------------------- |
| Under 4,096 s (about 68 minutes)    | 256 s                             |
| 4,096 s up to 65,536 s (18.2 hours) | 4,096 s (about 68 minutes)        |
| Up to 1,048,576 s (12.1 days)       | 65,536 s (18.2 hours)             |
| Up to 16,777,216 s (194 days)       | 1,048,576 s (12.1 days)           |
| Up to 268,435,456 s (8.5 years)     | 16,777,216 s (194 days)           |
| Up to 2^32 s                        | 268,435,456 s (8.5 years)         |

In other words, the step is 256 seconds below 4,096 seconds and otherwise the largest power of 16 that is not more than `d`. Times in the past need only be multiples of 256, and nothing may be 2^32 seconds or more ahead. A time off the grid, or a start that is not before the end, reverts with `InvalidTimestamps()`; an end time that has already passed reverts with `OrderAlreadyEnded()`.

Practical consequences:

- **An exact duration is usually not valid.** "Seven days from now" falls in the 65,536-second band, so the end time has to be rounded to a multiple of 65,536 seconds. Round down to the nearest valid time, or up to the next one, and show the user the actual end time.
- **To start immediately, use a start time of `0`** (or any valid past time). The order starts selling at the block that includes it.
- **A valid time stays valid** as the chain advances, because the step can only shrink as a time gets closer. A transaction that lands a few blocks late does not become invalid for that reason.

## Sale rate and `maxSaleRate`

An order's sale rate is `amount × 2^32 ÷ seconds remaining`, where the seconds run from the later of the start time and the block time until the end. So the same `amount` produces a higher rate if the transaction lands later. `maxSaleRate` bounds that: `increaseSellAmount` reverts with `MaxSaleRateExceeded()` if the computed rate is above it. Compute it from the latest time you are willing to land, for example `amount × 2^32 ÷ (endTime − (now + 600))` for a ten-minute window.

The contract charges the sale rate times the remaining duration, rounded up, which can be slightly less than `amount` ([`TWAMM.sol`][twamm-amount]). With an ERC-20 the difference is never pulled. With native ETH it is left in the Orders contract; see the next section.

## Native ETH

Native ETH is the zero address `0x0000000000000000000000000000000000000000`. Because it is the lowest possible address, it is always `token0`. No WETH is involved.

- **Selling ETH** (`isToken1 = 0`): send the amount as `msg.value` with `increaseSellAmount`. The Orders contract forwards only what the sale rate requires ([`Orders.sol`][orders-eth]), and any difference stays in the contract, where `refundNativeToken()` pays the whole ETH balance to whoever calls it. **Put `refundNativeToken()` in the same `multicall` as the sale** so the remainder comes back to you.
- **Selling an ERC-20**: approve the **Orders** contract for the amount. It pulls the tokens with `transferFrom` from the caller.
- **Buying ETH** (`isToken1 = 1`, selling token1): proceeds and refunds are sent as native ETH to the recipient, so a contract recipient must accept ETH.

## Order IDs

`mint(salt)` mints ID `keccak256(abi.encode(minter, salt, chainid, ordersAddress))` as a full `uint256` ([`BaseNonfungibleToken.sol`][saltToId]). You can compute it off chain, or read it with the contract's `saltToId(minter, salt)`, so a single `multicall` can mint the NFT and fund the order:

```text
multicall([
  mint(salt),
  increaseSellAmount(id, orderKey, amount, maxSaleRate),
  refundNativeToken(),        // when selling ETH
])
```

Keep the ID and the order key. They are all you need to read, collect from, or cancel the order later. `mintAndIncreaseSellAmount` is simpler but picks a pseudo-random ID, which you then read from the return value or the NFT's `Transfer` event.

To list orders an address already holds, call `GET /twap/orders/{owner}?chainId={chainId}` on the [Ekubo API](/api/). It returns each order NFT's `token_id` with its orders' tokens, fee, start and end times, sale rate, and amounts sold and withdrawn. A second order on the same NFT is added with `increaseSellAmount` on the existing ID and a different order key.

## Read, collect, and cancel

**Read.** Call `executeVirtualOrdersAndGetCurrentOrderInfo(id, orderKey)` with `eth_call`. It is not a `view` function, because it first brings the pool's virtual orders up to date, but under `eth_call` nothing is written. It returns the sale rate, the amount sold so far, the amount still to sell, and the proceeds not yet collected.

**Collect.** `collectProceeds(id, orderKey, recipient)` withdraws everything the order has bought so far. You can collect as often as you like, during the order or after it ends.

**Cancel.** `decreaseSaleRate(id, orderKey, saleRate, recipient)` with the order's whole current sale rate stops it and refunds the unsold amount. A smaller decrease scales the order down. Cancelling does not collect proceeds, so batch both:

```text
multicall([
  collectProceeds(id, orderKey, recipient),
  decreaseSaleRate(id, orderKey, saleRate, recipient),
])
```

After the end time there is nothing to cancel: `decreaseSaleRate` reverts with `OrderAlreadyEnded()`, and `collectProceeds` alone returns the rest.

Nothing executes an order except activity on its pool: swaps, position changes, other order updates, or an explicit `lockAndExecuteVirtualOrders(poolKey)` on the TWAMM extension, which anyone may call. Every read and write above runs that catch-up first, so the amounts they return are current.

## Errors

| Error                                                   | Cause                                                                                    |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `InvalidTimestamps()` `0xd22806e3`                      | A start or end time is off the grid or too far ahead, or the start is not before the end |
| `OrderAlreadyEnded()` `0x8e2d36e1`                      | The end time has passed                                                                  |
| `MaxSaleRateExceeded()` `0x0bf5618c`                    | The transaction landed so late that the sale rate exceeds `maxSaleRate`                  |
| `PoolNotInitialized()` `0x486aa307`                     | No TWAMM pool exists for the two tokens and the fee                                      |
| `NotUnauthorizedForToken(address,uint256)` `0x7da7562e` | The caller does not own and is not approved for the order NFT                            |
| `TokenDoesNotExist()` `0xceea21b6`                      | No order NFT exists with that ID, for example because it was computed wrongly            |

## Run the example

The script below simulates the full lifecycle on Ethereum: it places an order selling 1 ETH for USDC that ends about seven days later, lets one day pass, reads the order, collects the USDC bought, and cancels the rest. It uses `eth_simulateV1`, which runs several blocks with chosen timestamps against current state and keeps nothing, so it needs no wallet, key, or funds. The simulated sender is given 10 ETH by a state override.

You need Node.js 20 or later and an RPC endpoint that supports `eth_simulateV1`. The public `https://ethereum-rpc.publicnode.com` endpoint used below does. In an empty directory:

```sh
npm init -y
npm pkg set type=module
npm install viem@2.58.10 tsx@4.23.15
```

Save this as `twamm-lifecycle.ts`:

```ts
// Simulates the life of an Ekubo TWAMM order on Ethereum without signing or
// sending anything: place an order selling 1 native ETH for USDC over about
// seven days, let a day pass, read the order, collect its proceeds, and cancel.
import {
  createPublicClient,
  decodeFunctionResult,
  encodeAbiParameters,
  encodeFunctionData,
  formatEther,
  formatUnits,
  http,
  keccak256,
  pad,
  parseAbi,
  parseEther,
  toHex,
  type Hex,
} from "viem";
import { mainnet } from "viem/chains";

// Ethereum addresses from /reference/contracts/evm-v3/. Orders differs by chain.
const ORDERS = "0x3325428adB409c239E88ca472F50b0efe00E98B4";
const TWAMM = "0xd47f1B1eDCfEaBb08F6eBd8FC337c27E636C75BA";
const ETH = "0x0000000000000000000000000000000000000000"; // native ETH
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const USER = "0x000000000000000000000000000000000000bEEF"; // simulated sender
const RPC_URL = "https://ethereum-rpc.publicnode.com"; // must support eth_simulateV1

const abi = parseAbi([
  "struct OrderKey { address token0; address token1; bytes32 config; }",
  "function mint(bytes32 salt) payable returns (uint256 id)",
  "function increaseSellAmount(uint256 id, OrderKey orderKey, uint128 amount, uint112 maxSaleRate) payable returns (uint112 saleRate)",
  "function decreaseSaleRate(uint256 id, OrderKey orderKey, uint112 saleRateDecrease, address recipient) payable returns (uint112 refund)",
  "function collectProceeds(uint256 id, OrderKey orderKey, address recipient) payable returns (uint128 proceeds)",
  "function executeVirtualOrdersAndGetCurrentOrderInfo(uint256 id, OrderKey orderKey) returns (uint112 saleRate, uint256 amountSold, uint256 remainingSellAmount, uint128 purchasedAmount)",
  "function refundNativeToken() payable",
  "function multicall(bytes[] data) payable returns (bytes[])",
]);
const encode = (functionName: string, args: readonly unknown[] = []) =>
  encodeFunctionData({
    abi,
    functionName: functionName as never,
    args: args as never,
  });
const decode = (functionName: string, data: Hex): any =>
  decodeFunctionResult({ abi, functionName: functionName as never, data });

// 1. Find the TWAMM pool for the pair. The API returns addresses as decimal strings.
const { topPools } = await (
  await fetch(`https://prod-api.ekubo.org/pair/1/${ETH}/${USDC}/pools`)
).json();
const pool = topPools.find((p: any) => BigInt(p.extension) === BigInt(TWAMM));
if (!pool) throw new Error("this pair has no TWAMM pool");
const fee = BigInt(pool.fee);

// 2. Pick an end time on the grid. A time d seconds ahead must be a multiple
// of 256 if d < 4096, otherwise of the largest power of 16 that is <= d.
function stepSize(now: bigint, time: bigint): bigint {
  if (time < now + 4096n) return 256n;
  const msb = BigInt((time - now).toString(2).length - 1);
  return 1n << (msb - (msb % 4n));
}
const validTimeAtOrBefore = (now: bigint, target: bigint) =>
  target - (target % stepSize(now, target));

const client = createPublicClient({ chain: mainnet, transport: http(RPC_URL) });
const latest = await client.getBlock();
const placedAt = latest.timestamp + 12n; // timestamp of the simulated block
const DAY = 86_400n;
const endTime = validTimeAtOrBefore(placedAt, placedAt + 7n * DAY);

// 3. Build the order key. token0 < token1, so native ETH (0x0) is always token0,
// and selling token0 means isToken1 = false. startTime 0 (or any valid past
// time) starts the order immediately.
// config = fee (8 bytes) | isToken1 (1 byte) | 7 zero bytes | start (8) | end (8)
const config = (isToken1: boolean, start: bigint, end: bigint): Hex =>
  pad(
    toHex((fee << 192n) | (BigInt(isToken1) << 184n) | (start << 64n) | end),
    { size: 32 },
  );
const orderKey = {
  token0: ETH,
  token1: USDC,
  config: config(false, 0n, endTime),
} as const;

// 4. Size the order. saleRate = amount * 2^32 / seconds remaining, so a
// transaction that lands later gets a higher rate; maxSaleRate caps the delay.
const amount = parseEther("1");
const saleRateAt = (t: bigint) => (amount << 32n) / (endTime - t);
const maxSaleRate = saleRateAt(placedAt + 600n); // tolerate 10 minutes

// 5. Order ids are deterministic: keccak256(minter, salt, chainId, Orders).
const salt = keccak256(toHex("my-first-twamm-order"));
const id = BigInt(
  keccak256(
    encodeAbiParameters(
      [
        { type: "address" },
        { type: "bytes32" },
        { type: "uint256" },
        { type: "address" },
      ],
      [USER, salt, 1n, ORDERS],
    ),
  ),
);

// Place: mint the NFT, fund the order with msg.value, return unused wei.
const place = encode("multicall", [
  [
    encode("mint", [salt]),
    encode("increaseSellAmount", [id, orderKey, amount, maxSaleRate]),
    encode("refundNativeToken"),
  ],
]);
// Stop: collect what was bought, then cancel the whole remaining sale rate.
const stop = encode("multicall", [
  [
    encode("collectProceeds", [id, orderKey, USER]),
    encode("decreaseSaleRate", [id, orderKey, saleRateAt(placedAt), USER]),
  ],
]);

const [placeBlock, laterBlock] = await client.simulateBlocks({
  blocks: [
    {
      blockOverrides: { time: placedAt },
      stateOverrides: [{ address: USER, balance: parseEther("10") }],
      calls: [{ account: USER, to: ORDERS, data: place, value: amount }],
    },
    {
      blockOverrides: { time: placedAt + DAY },
      calls: [
        {
          account: USER,
          to: ORDERS,
          data: encode("executeVirtualOrdersAndGetCurrentOrderInfo", [
            id,
            orderKey,
          ]),
        },
        { account: USER, to: ORDERS, data: stop },
      ],
    },
  ],
});
for (const call of [...placeBlock!.calls, ...laterBlock!.calls]) {
  if (call.status !== "success") throw new Error(`reverted with ${call.data}`);
}

const placed = decode("multicall", placeBlock!.calls[0]!.data);
const [, sold, remaining, bought] = decode(
  "executeVirtualOrdersAndGetCurrentOrderInfo",
  laterBlock!.calls[0]!.data,
);
const [collected, cancelled] = decode("multicall", laterBlock!.calls[1]!.data);

console.log({
  block: latest.number,
  orderId: id,
  config: orderKey.config,
  endTime: new Date(Number(endTime) * 1000).toISOString(),
  saleRate: decode("increaseSellAmount", placed[1]),
  afterOneDay: {
    soldEth: formatEther(sold),
    remainingEth: formatEther(remaining),
    boughtUsdc: formatUnits(bought, 6),
  },
  collectedUsdc: formatUnits(decode("collectProceeds", collected), 6),
  refundedEth: formatEther(decode("decreaseSaleRate", cancelled)),
});
```

Run it:

```sh
npx tsx twamm-lifecycle.ts
```

On 9 December 2026 at block 26,595,602 it printed:

```text
{
  block: 26595602n,
  orderId: 74207543035264718323464092895287809491801641219199598559761084741086067177731n,
  config: '0x00c49ba5e353f7ce00000000000000000000000000000000000000006b230000',
  endTime: '2026-12-16T21:17:52.000Z',
  saleRate: 7150068165057126066899n,
  afterOneDay: {
    soldEth: '0.143834829670594933',
    remainingEth: '0.856165170329405067',
    boughtUsdc: '214.105429'
  },
  collectedUsdc: '214.105429',
  refundedEth: '0.856165170329405066'
}
```

The order sold about one seventh of its ETH in the first day, as a constant rate implies, and the refund is the unsold remainder less one wei of rounding. The USDC figure depends on the pool's price and on other orders while the order runs, so it changes from run to run.

To execute instead of simulating, send the same two `multicall` calldatas from your own wallet: the first with `value` equal to the ETH amount, the second at any later time. To sell an ERC-20, approve the Orders contract first, set `isToken1` to match the sell token's position, and send no value.

## Sources

[`Orders.sol`][orders], [`TWAMM.sol`][twamm], [`time.sol`][time], [`orderConfig.sol`][orderconfig], [`orderKey.sol`][orderkey], [`BaseNonfungibleToken.sol`][saltToId], and [`PayableMulticallable.sol`][multicall] at `v3.4.0`. `Orders.sol` is unchanged since `v3.1.1`, the release of the original managers. Every behavior on this page was checked by simulation against Ethereum on 9 December 2026.

[orders]: https://github.com/EkuboProtocol/evm-contracts/blob/v3.4.0/src/Orders.sol
[orders-eth]: https://github.com/EkuboProtocol/evm-contracts/blob/v3.4.0/src/Orders.sol#L145-L151
[twamm]: https://github.com/EkuboProtocol/evm-contracts/blob/v3.4.0/src/extensions/TWAMM.sol
[twamm-amount]: https://github.com/EkuboProtocol/evm-contracts/blob/v3.4.0/src/extensions/TWAMM.sol#L305-L324
[time]: https://github.com/EkuboProtocol/evm-contracts/blob/v3.4.0/src/math/time.sol#L12-L40
[orderconfig]: https://github.com/EkuboProtocol/evm-contracts/blob/v3.4.0/src/types/orderConfig.sol
[orderkey]: https://github.com/EkuboProtocol/evm-contracts/blob/v3.4.0/src/types/orderKey.sol
[saltToId]: https://github.com/EkuboProtocol/evm-contracts/blob/v3.4.0/src/base/BaseNonfungibleToken.sol#L89-L126
[multicall]: https://github.com/EkuboProtocol/evm-contracts/blob/v3.4.0/src/base/PayableMulticallable.sol
