import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next writes its own AGENTS.md / CLAUDE.md into this directory otherwise. Agent
  // instructions for this repo live at the root (CLAUDE.md, docs/agents/), not per-half.
  agentRules: false,
};

export default nextConfig;
