import type { NextConfig } from "next";

// Next.js csak renderel: az üzleti logika a C# API-ban van (ADR-0004).
// Minden oldal kérésenként renderel, mert build időben az API nem érhető el.
const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
};

export default nextConfig;
