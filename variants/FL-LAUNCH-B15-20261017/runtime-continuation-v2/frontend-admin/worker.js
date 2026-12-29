//#region src/launch/b10-policy.ts
var id = "[A-Za-z0-9_-]{2,128}";
var wallet = [
	{
		methods: ["POST"],
		path: /^\/v1\/auth\/(register|login|refresh|logout)$/
	},
	{
		methods: ["GET"],
		path: /^\/v1\/session$/
	},
	{
		methods: ["GET"],
		path: /^\/v1\/kyc\/status$/
	},
	{
		methods: ["GET"],
		path: /^\/v1\/wallet\/(assets|balances|accounts)$/
	},
	{
		methods: ["GET"],
		path: /^\/v1\/wallet\/transactions$/,
		query: [
			"assetCode",
			"limit",
			"cursor",
			"type",
			"status"
		],
		required: ["assetCode"]
	},
	{
		methods: ["GET"],
		path: new RegExp(`^/v1/wallet/accounts/${id}/transactions$`),
		query: [
			"assetCode",
			"limit",
			"cursor",
			"type",
			"status"
		],
		required: ["assetCode"]
	},
	{
		methods: ["GET"],
		path: new RegExp(`^/v1/wallet/transactions/${id}$`)
	},
	{
		methods: ["GET"],
		path: /^\/v1\/wallet\/operations$/,
		query: [
			"limit",
			"cursor",
			"type",
			"status"
		]
	},
	{
		methods: ["GET"],
		path: new RegExp(`^/v1/wallet/operations/${id}$`)
	},
	{
		methods: ["GET"],
		path: /^\/v1\/cards$/,
		query: ["limit", "cursor"]
	},
	{
		methods: ["GET"],
		path: new RegExp(`^/v1/cards/${id}$`)
	},
	{
		methods: ["GET"],
		path: new RegExp(`^/v1/cards/${id}/transactions$`),
		query: [
			"limit",
			"cursor",
			"status"
		]
	},
	{
		methods: ["GET"],
		path: new RegExp(`^/v1/cards/${id}/transactions/${id}$`)
	}
];
var admin = [
	{
		methods: ["POST"],
		path: /^\/admin\/auth\/(login|logout)$/
	},
	{
		methods: ["GET"],
		path: /^\/admin\/auth\/me$/
	},
	{
		methods: ["GET"],
		path: new RegExp(`^/admin/tenants/${id}/users/${id}/kyc$`),
		query: ["environment"],
		required: ["environment"]
	},
	{
		methods: ["GET"],
		path: new RegExp(`^/admin/tenants/${id}/users(?:/${id})?$`),
		query: ["environment"],
		required: ["environment"]
	},
	{
		methods: ["PATCH"],
		path: new RegExp(`^/admin/tenants/${id}/users/${id}/kyc$`)
	},
	{
		methods: ["GET"],
		path: new RegExp(`^/admin/tenants/${id}/cards/${id}/snapshot$`)
	},
	{
		methods: ["GET"],
		path: new RegExp(`^/admin/tenants/${id}/operations/card-support/[A-Za-z0-9._:-]{8,128}$`)
	},
	{
		methods: ["GET"],
		path: new RegExp(`^/admin/tenants/${id}/support-cases$`),
		query: ["traceId"],
		required: ["traceId"]
	},
	{
		methods: ["POST"],
		path: new RegExp(`^/admin/tenants/${id}/support-cases$`)
	},
	{
		methods: ["GET", "PATCH"],
		path: new RegExp(`^/admin/tenants/${id}/support-cases/${id}$`)
	}
];
function allowed(target, method, routes) {
	if (typeof target !== "string" || target.length > 4096 || !/^[\x21-\x7e]+$/.test(target)) return false;
	const [path, query, extra] = target.split("?");
	if (extra !== void 0 || /[%\\;#]/.test(path) || path.includes("//") || /\/(?:\.|\.\.)(?:\/|$)/.test(path)) return false;
	const route = routes.find((r) => r.methods.includes(method) && r.path.test(path));
	if (!route) return false;
	const seen = /* @__PURE__ */ new Set();
	for (const [key, value] of new URLSearchParams(query ?? "")) {
		if (method !== "GET" || !route.query?.includes(key) || seen.has(key) || !value) return false;
		seen.add(key);
		if (key === "environment" && !["TEST", "SANDBOX"].includes(value)) return false;
		if (key === "limit" && !/^(?:[1-9][0-9]?|100)$/.test(value)) return false;
		if (key === "assetCode" && !/^[A-Z][A-Z0-9]{1,15}$/.test(value)) return false;
		if (key === "cursor" && !/^[A-Za-z0-9._~+/=:-]{1,2048}$/.test(value)) return false;
		if ((key === "status" || key === "type") && !/^[A-Z][A-Z_]{1,39}$/.test(value)) return false;
		if (key === "traceId" && !/^[A-Za-z0-9._:-]{8,128}$/.test(value)) return false;
	}
	return (route.required ?? []).every((key) => seen.has(key));
}
var walletRequestAllowed = (path, method = "GET") => allowed(path, method, wallet);
var adminRequestAllowed = (path, method = "GET") => allowed(path, method, admin);
var serverRequestAllowed = (path, method) => path.startsWith("/api/") && (walletRequestAllowed(path.slice(4), method) || adminRequestAllowed(path.slice(4), method) || method === "GET" && /^\/api\/health(?:\/readiness)?$/.test(path));
//#endregion
//#region src/launch/preview-readonly-policy.ts
function previewRequestAllowed(target, method = "GET") {
	if (!serverRequestAllowed(target, method)) return false;
	if (method === "GET") return true;
	return method === "POST" && /^\/api\/(?:v1\/auth\/(?:login|logout|refresh)|admin\/auth\/(?:login|logout))$/.test(target);
}
//#endregion
//#region src/preview-gateway.ts
function required(env, key) {
	const v = env[key];
	if (typeof v !== "string" || !v.trim() || v.includes("NOT_BOUND")) throw Error("PREVIEW_UNBOUND");
	return v.trim();
}
function previewBindings(env, origin) {
	if (required(env, "FASTLINK_PREVIEW_STATUS") !== "OWNER_APPROVED") throw Error("PREVIEW_UNBOUND");
	if (required(env, "FASTLINK_PREVIEW_ORIGIN") !== origin || !origin.startsWith("https://")) throw Error("PREVIEW_ORIGIN");
	const backend = required(env, "FASTLINK_BACKEND_ORIGIN");
	if (!backend.startsWith("https://") || new URL(backend).origin !== backend) throw Error("PREVIEW_BACKEND");
	const buildSha = required(env, "FASTLINK_BUILD_SHA"), snapshot = required(env, "FASTLINK_SOURCE_SNAPSHOT"), candidate = required(env, "FASTLINK_CANDIDATE_ID");
	if (!/^[0-9a-f]{40}$/i.test(buildSha) || !/^[0-9a-f]{64}$/.test(snapshot) || !/^FL-LAUNCH-B13-[0-9]{8}$/.test(candidate)) throw Error("PREVIEW_VERSION");
	const expiry = Date.parse(required(env, "FASTLINK_PREVIEW_EXPIRES_AT"));
	if (!Number.isFinite(expiry) || expiry <= Date.now() || expiry > Date.now() + 24 * 36e5) throw Error("PREVIEW_EXPIRED");
	const proof = required(env, "FASTLINK_PREVIEW_GATEWAY_PROOF");
	if (proof.length < 48 || proof.length > 256) throw Error("PREVIEW_GATEWAY");
	const issuer = required(env, "FASTLINK_PREVIEW_ACCESS_ISSUER");
	if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)) throw Error("PREVIEW_ACCESS");
	return {
		backend,
		buildSha,
		snapshot,
		candidate,
		proof,
		issuer,
		audience: required(env, "FASTLINK_PREVIEW_ACCESS_AUDIENCE")
	};
}
function jsonPart(value) {
	if (!/^[A-Za-z0-9_-]+$/.test(value)) throw Error("PREVIEW_ACCESS");
	const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4));
	const v = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
	if (!v || typeof v !== "object" || Array.isArray(v)) throw Error("PREVIEW_ACCESS");
	return v;
}
async function previewAccess(request, env) {
	const binding = previewBindings(env, new URL(request.url).origin);
	const jwt = request.headers.get("cf-access-jwt-assertion");
	if (!jwt || jwt.length > 8192) throw Error("PREVIEW_ACCESS");
	const parts = jwt.split(".");
	if (parts.length !== 3) throw Error("PREVIEW_ACCESS");
	const header = jsonPart(parts[0]), claims = jsonPart(parts[1]);
	if (header.alg !== "RS256" || typeof header.kid !== "string" || claims.iss !== binding.issuer || !Array.isArray(claims.aud) || !claims.aud.includes(binding.audience) || typeof claims.exp !== "number" || claims.exp <= Date.now() / 1e3 || claims.nbf !== void 0 && (typeof claims.nbf !== "number" || claims.nbf > Date.now() / 1e3)) throw Error("PREVIEW_ACCESS");
	const emails = JSON.parse(required(env, "FASTLINK_PREVIEW_ALLOWED_EMAILS_JSON"));
	if (!Array.isArray(emails) || emails.length < 1 || emails.length > 25 || typeof claims.email !== "string" || !emails.includes(claims.email)) throw Error("PREVIEW_ACCESS");
	const jwks = JSON.parse(required(env, "FASTLINK_PREVIEW_ACCESS_JWKS_JSON"));
	if (!jwks || !Array.isArray(jwks.keys) || jwks.keys.length < 1 || jwks.keys.length > 8) throw Error("PREVIEW_ACCESS");
	const keys = jwks.keys.filter((k) => k.kid === header.kid);
	if (keys.length !== 1) throw Error("PREVIEW_ACCESS");
	const key = keys[0];
	if (key.kty !== "RSA" || key.alg !== "RS256" || key.use !== "sig" || [
		"d",
		"p",
		"q",
		"dp",
		"dq",
		"qi"
	].some((k) => key[k] !== void 0)) throw Error("PREVIEW_ACCESS");
	const imported = await crypto.subtle.importKey("jwk", key, {
		name: "RSASSA-PKCS1-v1_5",
		hash: "SHA-256"
	}, false, ["verify"]);
	if (!/^[A-Za-z0-9_-]+$/.test(parts[2])) throw Error("PREVIEW_ACCESS");
	const raw = atob(parts[2].replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - parts[2].length % 4) % 4));
	const signature = Uint8Array.from(raw, (c) => c.charCodeAt(0));
	if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5", imported, signature, new TextEncoder().encode(parts[0] + "." + parts[1]))) throw Error("PREVIEW_ACCESS");
	return binding;
}
function previewProxyHeaders(request, proof) {
	const h = new Headers(request.headers);
	for (const key of [
		"host",
		"forwarded",
		"x-forwarded-for",
		"x-forwarded-host",
		"x-forwarded-proto",
		"x-fastlink-preview-gateway",
		"x-fastlink-api-proxy",
		"cf-access-jwt-assertion"
	]) h.delete(key);
	const cookie = h.get("cookie");
	if (cookie) h.set("cookie", cookie.split(";").filter((x) => x.trim().split("=", 1)[0] !== "CF_Authorization").join(";"));
	h.set("x-fastlink-preview-gateway", proof);
	h.set("x-forwarded-host", new URL(request.url).host);
	h.set("x-forwarded-proto", "https");
	return h;
}
async function previewProxy(request, binding) {
	const u = new URL(request.url);
	if (!previewRequestAllowed(u.pathname + u.search, request.method)) return new Response("Request unavailable", { status: 403 });
	const target = new URL(u.pathname + u.search, binding.backend);
	const response = await fetch(target, {
		method: request.method,
		headers: previewProxyHeaders(request, binding.proof),
		body: request.method === "GET" ? void 0 : request.body,
		redirect: "manual"
	});
	const h = new Headers(response.headers);
	h.set("cache-control", "no-store");
	h.set("x-fastlink-source-commit", binding.buildSha);
	h.set("x-fastlink-source-snapshot", binding.snapshot);
	h.set("x-fastlink-candidate-id", binding.candidate);
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers: h
	});
}
//#endregion
//#region src/preview-worker.ts
var preview_worker_default = { async fetch(request, env) {
	try {
		const binding = await previewAccess(request, env), url = new URL(request.url);
		if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return previewProxy(request, binding);
		if (url.pathname === "/runtime-config.js") return new Response("window.__FASTLINK_RUNTIME__ = Object.freeze(" + JSON.stringify({
			environment: "TEST",
			apiUrl: "/api",
			buildSha: binding.buildSha
		}) + ");", { headers: {
			"content-type": "application/javascript",
			"cache-control": "no-store"
		} });
		if (url.pathname === "/healthz") return Response.json({
			status: "liveness",
			candidateId: binding.candidate,
			sourceCommit: binding.buildSha,
			sourceSnapshot: binding.snapshot,
			deploymentId: null,
			Gate1: "NOT_PASSED",
			wholeProjectReady: false
		});
		return await env.ASSETS.fetch(request);
	} catch {
		return new Response("Preview unavailable", {
			status: 503,
			headers: { "cache-control": "no-store" }
		});
	}
} };
//#endregion
export { preview_worker_default as default };
