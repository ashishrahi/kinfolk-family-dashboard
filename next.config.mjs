/** @type {import('next').NextConfig} */
const noStoreHeaders = [
  { key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" },
  { key: "Pragma", value: "no-cache" },
];

const nextConfig = {
  async headers() {
    return [
      "/dashboard/:path*",
      "/family-members/:path*",
      "/events/:path*",
      "/help/:path*",
      "/reminders/:path*",
      "/settings/:path*",
      "/shopping/:path*",
      "/tasks/:path*",
    ].map((source) => ({ source, headers: noStoreHeaders }));
  },
};

export default nextConfig;
