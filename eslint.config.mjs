import next from "eslint-config-next";

export default [
  ...next,
  { ignores: ["sandbox/**", ".next/**", "dist/**", ".wrangler/**", "public/**", "seed/**"] },
  {
    rules: {
      "@next/next/no-img-element": "off", // images are self-hosted SVG/R2; next/image optimisation is optional on Workers
    },
  },
];
