import fs from "fs";
import path from "path";
import vm from "vm";

const root = path.resolve(__dirname, "../..");
const readLf = (relativePath: string) =>
  fs
    .readFileSync(path.join(root, relativePath), "utf8")
    .replace(/\r\n/g, "\n");

const entrypoint = readLf("docker-entrypoint.d/30-configure-runtime.sh");
const nginxConf = readLf("nginx.conf");

const runtimeConfigSnippet = () => {
  const match = entrypoint.match(
    /cat > [^\n]*runtime-config\.js <<EOF\n([\s\S]*?)\nEOF/
  );
  expect(match).not.toBeNull();
  return match![1];
};

const apiLocationBlock = () => {
  const match = nginxConf.match(/location\s+\/api\s*\{[\s\S]*?\n\s*\}/);
  expect(match).not.toBeNull();
  return match![0];
};

describe("same-origin API deployment", () => {
  it("writes a runtime config that points the browser at same-origin /api", () => {
    const sandbox: { window: Record<string, any> } = { window: {} };

    vm.runInNewContext(runtimeConfigSnippet(), sandbox);

    expect(sandbox.window.__APP_CONFIG__).toEqual({ API_ORIGIN: "" });
  });

  it("keeps API_ORIGIN as the server-only upstream and never exposes it to the browser", () => {
    const snippet = runtimeConfigSnippet();

    expect(entrypoint).toContain("API_ORIGIN environment variable is required.");
    expect(entrypoint).toContain("envsubst '${API_ORIGIN}'");
    expect(snippet).not.toContain("ESCAPED_API_ORIGIN");
    expect(snippet).not.toMatch(/\$\{?API_ORIGIN/);
  });

  it("proxies /api to the upstream with the upstream Host header and TLS SNI", () => {
    expect(nginxConf).toContain("proxy_pass ${API_ORIGIN};");

    const renderedBlock = apiLocationBlock().replace(
      /\$\{API_ORIGIN\}/g,
      "https://api.example.com"
    );

    expect(renderedBlock).toContain("proxy_pass https://api.example.com;");
    expect(renderedBlock).not.toContain(
      "proxy_pass https://api.example.com/api/"
    );
    expect(renderedBlock).toMatch(/proxy_ssl_server_name on;/);
    expect(renderedBlock).toMatch(/proxy_set_header Host \$proxy_host;/);
    expect(renderedBlock).not.toMatch(/proxy_set_header Host \$host;/);
  });

  it("does not add nginx's 1 MB body limit or 60 s timeout to API requests", () => {
    const block = apiLocationBlock();

    expect(block).toMatch(/client_max_body_size 0;/);
    expect(block).toMatch(/proxy_read_timeout 300s;/);
    expect(block).toMatch(/proxy_send_timeout 300s;/);
  });
});

describe("browser API client with same-origin runtime config", () => {
  const originalAppConfig = window.__APP_CONFIG__;
  const envKeys = [
    "REACT_APP_API_ORIGIN",
    "REACT_APP_API_BASE",
    "NEXT_PUBLIC_API_ORIGIN",
    "NEXT_PUBLIC_API_BASE",
  ];
  const originalEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of envKeys) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    jest.resetModules();
    window.__APP_CONFIG__ = originalAppConfig;
    for (const key of envKeys) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
  });

  it("resolves every API URL as a same-origin /api path when API_ORIGIN is empty", async () => {
    window.__APP_CONFIG__ = { API_ORIGIN: "" };
    jest.resetModules();

    const { API_BASE, API_ORIGIN, API_REFRESH_URL, apiUrl, apiOriginUrl } =
      await import("./api");

    expect(API_ORIGIN).toBe("");
    expect(API_BASE).toBe("/api");
    expect(API_REFRESH_URL).toBe("/api/user/refresh");
    expect(apiUrl("user/me")).toBe("/api/user/me");
    expect(apiUrl("logo-content/91")).toBe("/api/logo-content/91");
    expect(apiOriginUrl("/api/file/photo/1")).toBe("/api/file/photo/1");
  });
});
