// Railway Infrastructure as Code for Social Media Manager.
// Apply with the Railway CLI:  railway config plan   →   railway config apply
// Docs: https://docs.railway.com/infrastructure-as-code
//
// Secrets are NOT stored here. Values marked preserve() are entered once in the Railway
// dashboard (service → Variables) and kept on every apply.
import { defineRailway, github, preserve, project, service, volume } from "railway/iac";

// ⚠️ Change this to your GitHub repository ("owner/name") and branch.
const REPO = "your-github-user/social-media-manager";
const BRANCH = "main";

export default defineRailway(() => {
  // Persistent disk for .data: connections (encrypted tokens), post log, uploaded media.
  const data = volume("smm-data");

  const web = service("social-media-manager", {
    source: github(REPO, { branch: BRANCH }),
    build: "npm run build",
    start: "npm run start", // next start listens on $PORT and 0.0.0.0
    healthcheck: "/api/health",
    healthcheckTimeout: 120,
    // Must stay 1: the file store and scheduler assume a single instance (Railway also
    // doesn't allow replicas on services with a volume).
    replicas: 1,
    deploy: { restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 10 },
    volumeMounts: { "/data": data },
    env: {
      NODE_ENV: "production",
      DATA_DIR: "/data",
      RAILPACK_NODE_VERSION: "22",

      // Public URL of this service. Railway fills RAILWAY_PUBLIC_DOMAIN once a domain exists.
      // If you add a custom domain, set these two to https://your-domain instead.
      PUBLIC_BASE_URL: "https://${{RAILWAY_PUBLIC_DOMAIN}}",
      APP_URL: "https://${{RAILWAY_PUBLIC_DOMAIN}}",

      // Routing + API versions
      DIRECT_PLATFORMS: "facebook,instagram,linkedin",
      META_GRAPH_VERSION: "v26.0",
      LINKEDIN_VERSION: "202611",

      // Generated once by Railway, then kept. Never change TOKEN_ENCRYPTION_KEY after
      // connecting accounts (stored tokens could no longer be decrypted).
      TOKEN_ENCRYPTION_KEY: { generator: "${{secret(64)}}", isSealed: true },
      CRON_SECRET: { generator: "${{secret(32)}}", isSealed: true },

      // Set these yourself in the dashboard (Variables tab); apply keeps them.
      DASHBOARD_USER: preserve(),
      DASHBOARD_PASSWORD: preserve(),
      META_APP_ID: preserve(),
      META_APP_SECRET: preserve(),
      LINKEDIN_CLIENT_ID: preserve(),
      LINKEDIN_CLIENT_SECRET: preserve(),
      UPLOAD_POST_API_KEY: preserve(),
      UPLOAD_POST_DEFAULT_PROFILE: preserve(),
    },
  });

  return project("social-media-manager", { resources: [web, data] });
});
