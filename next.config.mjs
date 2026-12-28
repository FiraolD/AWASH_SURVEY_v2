const appUrl = process.env.APP_URL ? new URL(process.env.APP_URL) : null;
if (appUrl && appUrl.protocol !== "http:" && appUrl.protocol !== "https:") {
  throw new Error("APP_URL must use HTTP or HTTPS.");
}
const appHost = appUrl?.host ?? null;
const isDevelopment = process.env.NODE_ENV !== "production";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // ---------------------------------------------------------------
  // Basics
  // ---------------------------------------------------------------
  reactStrictMode: true,
  output: "standalone",
  distDir:
    process.env.NEXT_BUILD_DIR ??
    (isDevelopment ? ".next-dev" : ".next"),
  poweredByHeader: false,
  compress: true,
  allowedDevOrigins: ["10.1.12.21"],

  // ---------------------------------------------------------------
  // Experiments (Windows Stability, Bundle Optimization & Proxy Server Actions)
  // ---------------------------------------------------------------
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts"],
    serverActions: {
      bodySizeLimit: "4mb",
      allowedOrigins: [
        ...(isDevelopment
          ? ["localhost:3000", "127.0.0.1:3000", "localhost:3099", "127.0.0.1:3099"]
          : []),
        ...(process.env.K_SERVICE ? ["*.run.app", "*.*.run.app"] : []),
        ...(appHost ? [appHost] : []),
      ],
    },

    // Windows: the worker pool used for compilation is unreliable.
    // Restrict to single worker only on win32; Linux/Cloud builds use all cores.
    ...(process.platform === "win32" ? { workerThreads: false, cpus: 1 } : {}),
  },

  // ---------------------------------------------------------------
  // Packages that must not be bundled by webpack
  // ---------------------------------------------------------------
  // Keeps pdfkit and @react-pdf/renderer external so Next.js doesn't 
  // break their internal file paths (fixes the Helvetica font crash).
  serverExternalPackages: ["@react-pdf/renderer", "pdfkit", "bcryptjs"],

  // pdfkit loads its fonts by computed path, which the standalone tracer misses
  // seed spreadsheets are not needed at runtime (and Excel locks them on Windows)
  outputFileTracingExcludes: {
    "/**": ["./db/seed/*.xlsx"],
  },
  outputFileTracingIncludes: {
    "/**": ["./node_modules/pdfkit/js/**/*"],
  },

  // ---------------------------------------------------------------
  // Images
  // ---------------------------------------------------------------
  images: { unoptimized: true },

  // ---------------------------------------------------------------
  // Build must fail loudly on real problems
  // ---------------------------------------------------------------
  eslint: {
    ignoreDuringBuilds: false,
  },
  typescript: {
    ignoreBuildErrors: false,
  },

  // ---------------------------------------------------------------
  // HTTP headers
  // ---------------------------------------------------------------
  async headers() {
    const isProd = process.env.NODE_ENV === "production";
    const isIframePreview = Boolean(process.env.K_SERVICE);
    const frameAncestors = isIframePreview
      ? "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com"
      : "frame-ancestors 'self'";

    const csp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "object-src 'self' blob:",
      "frame-src 'self' blob:",
      "base-uri 'self'",
      "form-action 'self'",
      frameAncestors,
    ].join("; ");

    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          ...(!isIframePreview
            ? [{ key: "X-Frame-Options", value: "SAMEORIGIN" }]
            : []),
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          ...(isProd
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=31536000; includeSubDomains",
                },
              ]
            : []),
        ],
      },

      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },

      {
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },

      {
        source: "/_next/data/:path*",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },

      {
        source: "/fonts/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },

      {
        source: "/logo.jpg",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },

      {
        source: "/stamp.png",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;