/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // jsdom (used by DOMPurify on the server) must not be bundled
  experimental: { serverComponentsExternalPackages: ["isomorphic-dompurify", "jsdom"] },
};
export default nextConfig;
