// @ts-check
import sitemap from "@astrojs/sitemap";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import starlightLlmsTxt from "starlight-llms-txt";
import rehypeBaseLinks, { withBase } from "./src/plugins/rehype-base-links.mjs";

// docs.ekubo.org by default. ekubo.org builds the same pages under its /docs/
// path with DOCS_SITE=https://ekubo.org DOCS_BASE=/docs/.
const site = process.env.DOCS_SITE ?? "https://docs.ekubo.org";
const base = (process.env.DOCS_BASE ?? "/").replace(/\/?$/, "/");
/** A path on this site, with the base path. */
const path = (/** @type {string} */ value) => withBase(value, base);
/** An absolute URL on this site. */
const url = (/** @type {string} */ value) => new URL(path(value), site).href;
/** A blog post, on ekubo.org when the docs are. */
const blogPost = (/** @type {string} */ slug) =>
  new URL(site).hostname === "ekubo.org"
    ? `/blog/${slug}/`
    : `https://ekubo.org/blog/${slug}/`;

export default defineConfig({
  site,
  base,
  output: "static",
  trailingSlash: "always",
  markdown: { rehypePlugins: [[rehypeBaseLinks, { base }]] },
  integrations: [
    sitemap(),
    starlight({
      title: "Ekubo Docs",
      description:
        "Documentation for Ekubo Protocol users, integrators, and developers.",
      favicon: "/favicon.svg",
      // ekubo.org's colours and type, from the interface's shared tokens:
      // its build passes their Starlight theme in DOCS_THEME_CSS.
      customCss: [
        ...(process.env.DOCS_THEME_CSS ? [process.env.DOCS_THEME_CSS] : []),
        "./src/styles/custom.css",
      ],
      components: {
        SiteTitle: "./src/components/SiteTitle.astro",
        ThemeSelect: "./src/components/ThemeToggle.astro",
        Footer: "./src/components/Footer.astro",
      },
      editLink: {
        baseUrl: "https://github.com/EkuboProtocol/docs/edit/main/",
      },
      head: [
        { tag: "meta", attrs: { name: "theme-color", content: "#661cc4" } },
        {
          tag: "link",
          attrs: {
            rel: "alternate",
            type: "text/plain",
            href: path("/llms.txt"),
            title: "LLM documentation index",
          },
        },
        {
          tag: "script",
          content: `document.addEventListener("DOMContentLoaded", () => {
            const searchButton = document.querySelector('button[data-open-modal]');
            if (searchButton?.textContent?.trim()) {
              searchButton.setAttribute('aria-label', searchButton.textContent.trim());
            }
            for (const element of document.querySelectorAll("pre, table")) {
              if (element.scrollWidth > element.clientWidth) element.tabIndex = 0;
            }
            const asides = new Map();
            for (const aside of document.querySelectorAll(".starlight-aside[aria-label]")) {
              const label = aside.getAttribute("aria-label");
              if (!label) continue;
              const group = asides.get(label) ?? [];
              group.push(aside);
              asides.set(label, group);
            }
            for (const [label, group] of asides) {
              if (group.length < 2) continue;
              group.forEach((aside, index) => aside.setAttribute("aria-label", label + " " + (index + 1)));
            }
            const regions = new Map();
            for (const region of document.querySelectorAll('[role="region"]')) {
              const labelledBy = region.getAttribute("aria-labelledby");
              const label = region.getAttribute("aria-label") ||
                (labelledBy && document.getElementById(labelledBy)?.textContent?.trim());
              if (!label) continue;
              const group = regions.get(label) ?? [];
              group.push(region);
              regions.set(label, group);
            }
            for (const [label, group] of regions) {
              if (group.length < 2) continue;
              group.forEach((region, index) => {
                region.setAttribute("aria-label", label + " " + (index + 1));
                region.removeAttribute("aria-labelledby");
              });
            }
            const labelCodeRegions = () => {
              document.querySelectorAll("pre").forEach((region, index) => {
                region.setAttribute("aria-label", "Code example " + (index + 1));
                region.removeAttribute("aria-labelledby");
              });
            };
            labelCodeRegions();
            // Expressive Code adds overflow landmarks after DOMContentLoaded.
            // Label them once its layout work has completed as well.
            window.setTimeout(labelCodeRegions, 100);
          });`,
        },
      ],
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/EkuboProtocol",
        },
        {
          icon: "discord",
          label: "Discord",
          href: "https://discord.ekubo.org",
        },
        { icon: "x.com", label: "X", href: "https://x.com/EkuboProtocol" },
      ],
      plugins: [
        starlightLlmsTxt({
          projectName: "Ekubo Protocol",
          description:
            "Documentation for using and integrating Ekubo Protocol.",
          details:
            "The interactive API reference is generated from the live OpenAPI specifications on every build.",
          optionalLinks: [
            {
              label: "Compare swap quotes with an AI agent",
              url: url(
                "/integration-guides/compare-swap-quotes-with-an-agent/",
              ),
              description:
                "Indicative, read-only EVM quote comparison; execution is a separate continuation",
            },
            {
              label: "TWAMM orders on EVM",
              url: url("/integration-guides/twamm-orders/"),
              description:
                "Place, read, collect from and cancel TWAMM (DCA) orders from code: Orders contract, order key, valid time grid, native ETH, runnable simulation",
            },
            {
              label: "Manage LP positions with the MCP server",
              url: url("/integration-guides/manage-lp-positions-with-mcp/"),
              description:
                "LP bot workflow for Ekubo and Uniswap v3/v4 positions: list, read current fees and principal, prepare fee collection and withdrawals",
            },
            {
              label: "SDKs",
              url: url("/integration-guides/sdks/"),
              description:
                "Rust and TypeScript SDKs, and what the 0.0.x version of @ekubo/sdk means for production use",
            },
            {
              label: "Migrate a Uniswap v3 integration",
              url: url("/integration-guides/migrating-from-uniswap-v3/"),
              description:
                "Evaluate EVM semantic differences and new-adapter work; not a drop-in replacement",
            },
            {
              label: "Ekubo vs Uniswap v4",
              url: url("/comparisons/ekubo-vs-uniswap-v4/"),
              description:
                "EVM singleton design, extensions and hooks, fees, ticks, licensing, and when Uniswap v4 fits better",
            },
            {
              label: "Gas for multi-pool swaps",
              url: url("/comparisons/multi-pool-swap-gas/"),
              description:
                "Measured one- to three-pool route gas on Ethereum for Ekubo, Uniswap v4 and v3, and when gas is not decisive",
            },
            {
              label: "TWAMM and TWAP orders",
              url: url("/comparisons/twamm-and-twap-orders/"),
              description:
                "Ekubo TWAMM compared with CoW Protocol TWAP orders and Fraxswap for gradual EVM trades, with each design's limits",
            },
            {
              label: "Concentrated liquidity ranges",
              url: url("/comparisons/concentrated-liquidity-ranges/"),
              description:
                "Tick size, tick spacing, mint gas and protocol fees on Ekubo, Uniswap v3 and v4, with a worked ETH/USDC example",
            },
            {
              label: "AI tools for developers",
              url: url("/integration-guides/ai-tools/"),
              description:
                "Reusable developer skills and the EVM extension lock/forward/settle workflow",
            },
            {
              label: "Ekubo extension-authoring skill",
              url: "https://github.com/EkuboProtocol/evm-contracts/tree/main/skills/ekubo-extension-authoring",
              description:
                "SKILL.md with architecture patterns and a testing checklist",
            },
            {
              label: "Ekubo API OpenAPI 3.1",
              url: url("/openapi/ekubo.json"),
              description:
                "Machine-readable snapshot used to generate the API reference",
            },
            {
              label: "Quoter API OpenAPI 3.1",
              url: url("/openapi/quoter.json"),
              description:
                "Machine-readable snapshot used to generate the quoter reference",
            },
            {
              label: "Interactive API reference",
              url: url("/api/"),
              description:
                "Search both APIs, inspect schemas and examples, and test requests",
            },
          ],
        }),
      ],
      sidebar: [
        {
          label: "About Ekubo",
          items: [
            { label: "Introduction", slug: "index" },
            { label: "Features", slug: "about-ekubo/features" },
            { label: "Vision", slug: "about-ekubo/vision" },
            { label: "V3 Whitepaper", slug: "about-ekubo/v3-whitepaper" },
          ],
        },
        {
          label: "Products",
          items: [
            { label: "Overview", slug: "products" },
            { label: "Trading", slug: "products/trading" },
            { label: "Providing liquidity", slug: "products/liquidity" },
            { label: "Ve33 and STONX", slug: "products/ve33" },
            { label: "Rewards and incentives", slug: "products/rewards" },
            { label: "Indexer", slug: "products/indexer" },
            { label: "MCP server", slug: "products/mcp-server" },
            { label: "Governance", slug: "products/governance" },
          ],
        },
        {
          label: "Wallet",
          items: [
            { label: "Overview", slug: "wallet" },
            { label: "Install", slug: "wallet/install" },
            { label: "AI agents", slug: "wallet/agents" },
            { label: "Supported protocols", slug: "wallet/protocols" },
            { label: "Build a plan producer", slug: "wallet/producers" },
            { label: "Review requests", slug: "wallet/approvals" },
            { label: "Signing policies", slug: "wallet/policies" },
            { label: "Automations", slug: "wallet/automations" },
            { label: "WalletConnect", slug: "wallet/walletconnect" },
            { label: "Security and privacy", slug: "wallet/security" },
          ],
        },
        {
          label: "Concepts",
          items: [
            { label: "Key concepts", slug: "concepts/key-concepts" },
            {
              label: "Protocol architecture",
              slug: "concepts/architecture",
            },
            {
              label: "Extensions",
              slug: "concepts/extensions",
              items: [
                {
                  label: "Compared to Uniswap v4 hooks",
                  link: blogPost("ekubo-extensions-vs-uniswap-v4-hooks"),
                },
              ],
            },
          ],
        },
        {
          label: "Comparisons",
          items: [
            {
              label: "Ekubo vs Uniswap v4",
              slug: "comparisons/ekubo-vs-uniswap-v4",
            },
            {
              label: "Gas for multi-pool swaps",
              slug: "comparisons/multi-pool-swap-gas",
            },
            {
              label: "TWAMM and TWAP orders",
              slug: "comparisons/twamm-and-twap-orders",
            },
            {
              label: "Concentrated liquidity ranges",
              slug: "comparisons/concentrated-liquidity-ranges",
            },
          ],
        },
        {
          label: "User Guides",
          items: [
            { label: "Add liquidity", slug: "user-guides/add-liquidity" },
            {
              label: "Dollar-cost average orders",
              slug: "user-guides/dollar-cost-average-orders",
            },
            { label: "EKUBO token", slug: "user-guides/ekubo-token" },
            {
              label: "Participate in governance",
              slug: "user-guides/governance",
            },
          ],
        },
        {
          label: "Integration Guides",
          items: [
            { label: "Integrating Ekubo", slug: "integration-guides" },
            { label: "SDKs", slug: "integration-guides/sdks" },
            {
              label: "AI tools for developers",
              slug: "integration-guides/ai-tools",
            },
            { label: "Swapping", slug: "integration-guides/swapping" },
            { label: "Yul Router", slug: "integration-guides/yul-router" },
            {
              label: "TWAMM orders on EVM",
              slug: "integration-guides/twamm-orders",
            },
            { label: "Aggregators", slug: "integration-guides/aggregators" },
            {
              label: "Embedding the widget",
              slug: "integration-guides/embedding",
            },
            {
              label: "Signed exclusive swaps",
              slug: "integration-guides/signed-exclusive-swaps",
            },
            {
              label: "Reading pool price",
              slug: "integration-guides/reading-pool-price",
            },
            {
              label: "Compare swap quotes with an agent",
              slug: "integration-guides/compare-swap-quotes-with-an-agent",
            },
            {
              label: "Manage LP positions with MCP",
              slug: "integration-guides/manage-lp-positions-with-mcp",
            },
            {
              label: "Migrating from Uniswap v3",
              slug: "integration-guides/migrating-from-uniswap-v3",
            },
          ],
        },
        {
          label: "Reference",
          items: [
            { label: "Pool math", slug: "reference/pool-math" },
            {
              label: "Price representation",
              slug: "reference/price-representation",
            },
            { label: "Gas efficiency", slug: "reference/gas-efficiency" },
            {
              label: "Contract addresses",
              slug: "reference/contracts",
              items: [
                { label: "EVM (V3)", slug: "reference/contracts/evm-v3" },
                {
                  label: "Peripheral ownership",
                  slug: "reference/contracts/peripheral-ownership",
                },
                { label: "Starknet", slug: "reference/contracts/starknet" },
                {
                  label: "Starknet Sepolia",
                  slug: "reference/contracts/starknet-sepolia",
                },
                { label: "Governance", slug: "reference/contracts/governance" },
                {
                  label: "Governance Sepolia",
                  slug: "reference/contracts/governance-sepolia",
                },
                {
                  label: "EVM (V2, deprecated)",
                  slug: "reference/contracts/evm-v2",
                },
              ],
            },
            {
              label: "API reference",
              link: "/api/",
            },
            { label: "Audits", slug: "reference/audits" },
          ],
        },
      ],
    }),
  ],
});
