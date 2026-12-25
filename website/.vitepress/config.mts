import { defineConfig } from "vitepress";

// Served from GitHub Pages at https://maskeynihal.github.io/agent-ready/.
// For a custom domain or another host, set DOCS_BASE=/ when building.
const base = process.env.DOCS_BASE ?? "/agent-ready/";
const repo = "https://github.com/maskeynihal/agent-ready";

export default defineConfig({
  title: "agent-ready",
  description:
    "Set up a TypeScript repo so AI coding agents reuse your code, test their work and show proof in every pull request.",
  base,
  cleanUrls: true,
  lastUpdated: true,
  head: [["link", { rel: "icon", href: `${base}favicon.svg`, type: "image/svg+xml" }]],
  themeConfig: {
    logo: "/favicon.svg",
    nav: [
      { text: "Guide", link: "/guide/getting-started" },
      { text: "Reference", link: "/reference/cli" },
      { text: "Example", link: "/example/monorepo" },
    ],
    sidebar: [
      {
        text: "Guide",
        items: [
          { text: "Why agent-ready", link: "/guide/why" },
          { text: "Getting started", link: "/guide/getting-started" },
          { text: "What you get", link: "/guide/what-you-get" },
          { text: "Rolling it out", link: "/guide/rolling-out" },
          { text: "Working with agents", link: "/guide/workflow" },
          { text: "Opus 5.6 and Sonnet 5.6", link: "/guide/claude-models" },
          { text: "Software factory", link: "/guide/software-factory" },
          { text: "Proof and blast radius", link: "/guide/proof" },
          { text: "Lessons from harness optimisation", link: "/guide/harness-lessons" },
          { text: "Checks over prose", link: "/guide/checks-over-prose" },
        ],
      },
      {
        text: "Reference",
        items: [
          { text: "CLI", link: "/reference/cli" },
          { text: "Files and scripts", link: "/reference/files" },
          { text: "Customising", link: "/reference/customising" },
          { text: "FAQ", link: "/reference/faq" },
        ],
      },
      {
        text: "Example",
        items: [
          { text: "The example monorepo", link: "/example/monorepo" },
          { text: "Deploying web and API separately", link: "/example/deploy" },
          { text: "Before and after", link: "/example/before-after" },
        ],
      },
      { text: "Contributing", link: "/contributing" },
    ],
    socialLinks: [{ icon: "github", link: repo }],
    editLink: { pattern: `${repo}/edit/main/website/:path`, text: "Edit this page on GitHub" },
    search: { provider: "local" },
    footer: { message: "MIT licence", copyright: "agent-ready" },
  },
});
