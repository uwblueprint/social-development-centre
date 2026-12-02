import type { NextConfig } from "next";
import { withYak } from "next-yak/withYak";

const nextConfig: NextConfig = {
  // Keeps the dev tools button from covering the sidebar's profile menu.
  devIndicators: { position: "bottom-right" },
  // Opportunity images are posted with the form as data URLs; the service caps them at about 2 MB.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  // The guides and their images are read with fs at runtime, so the file trace doesn't find them on its own.
  outputFileTracingIncludes: {
    "/admin/documentation": ["./docs/user-guide/*.md"],
    "/api/admin-search": ["./docs/user-guide/*.md"],
    "/documentation-assets/\\[\\.\\.\\.path\\]": ["./docs/user-guide/img/**"],
  },
};

export default withYak(nextConfig);
