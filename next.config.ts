import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const security = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["pg", "exceljs", "@react-pdf/renderer", "word-extractor", "mammoth", "unpdf"],
  headers: async () => [{ source: "/:path*", headers: security }],
};

export default withWorkflow(config);
