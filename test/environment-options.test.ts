import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyEnvironmentOptions } from "../src/environment-options.js";
import { MockHttp } from "../src/mock-http.js";

describe("applyEnvironmentOptions", () => {
	it("keeps the defaults when no variable is set", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, {});
		expect(server.port).toBe(3000);
		expect(server.host).toBe("0.0.0.0");
		expect(server.autoDetectPort).toBe(true);
		expect(server.helmet).toBe(true);
		expect(server.staticFiles).toBe(true);
		expect(server.apiDocs).toBe(true);
		expect(server.logging).toBe(true);
		expect(server.pluginTimeout).toBeUndefined();
		expect(server.http2).toBe(false);
		expect(server.http1).toBe(true);
		expect(server.https).toBeUndefined();
		expect(server.httpBin.httpMethods).toBe(true);
		expect(server.httpBin.auth).toBe(true);
		expect(server.rateLimit).toEqual({
			max: 1000,
			timeWindow: "1 minute",
			allowList: ["127.0.0.1", "::1"],
		});
	});

	it("ignores a blank variable", () => {
		const server = new MockHttp({ port: 9, logging: false });
		applyEnvironmentOptions(server, { PORT: "   ", LOGGING: "  " });
		expect(server.port).toBe(9);
		expect(server.logging).toBe(false);
	});

	it("applies each scalar option and keeps the other route groups", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, {
			PORT: "8080",
			HOST: "  127.0.0.1  ",
			AUTO_DETECT_PORT: "false",
			HELMET: "false",
			STATIC_FILES: "false",
			API_DOCS: "false",
			SITE_DIST_PATH: "./site-from-env",
			LOGGING: "false",
			PLUGIN_TIMEOUT: "0",
			HTTP2: "true",
			HTTP1: "false",
			HTTP_BIN_AUTH: "false",
			HTTP_BIN_BINS: "true",
			RATE_LIMIT_MAX: "25",
			RATE_LIMIT_TIME_WINDOW: "1 minute",
			RATE_LIMIT_ALLOW_LIST: "10.0.0.8, 10.0.0.9",
			RATE_LIMIT_CACHE: "10",
			RATE_LIMIT_BAN: "2",
			RATE_LIMIT_SKIP_ON_ERROR: "true",
			RATE_LIMIT_CONTINUE_EXCEEDING: "true",
			RATE_LIMIT_ENABLE_DRAFT_SPEC: "true",
		});
		expect(server.port).toBe(8080);
		expect(server.host).toBe("127.0.0.1");
		expect(server.autoDetectPort).toBe(false);
		expect(server.helmet).toBe(false);
		expect(server.staticFiles).toBe(false);
		expect(server.apiDocs).toBe(false);
		expect(server.siteDistPath).toBe(path.resolve("./site-from-env"));
		expect(server.logging).toBe(false);
		expect(server.pluginTimeout).toBe(0);
		expect(server.http2).toBe(true);
		expect(server.http1).toBe(false);
		expect(server.httpBin.auth).toBe(false);
		expect(server.httpBin.bins).toBe(true);
		expect(server.httpBin.httpMethods).toBe(true);
		expect(server.rateLimit).toEqual({
			max: 25,
			timeWindow: "1 minute",
			allowList: ["10.0.0.8", "10.0.0.9"],
			cache: 10,
			ban: 2,
			skipOnError: true,
			continueExceeding: true,
			enableDraftSpec: true,
		});
	});

	it("lets true and false override the current boolean values", () => {
		const server = new MockHttp({
			autoDetectPort: false,
			logging: false,
			http2: true,
			helmet: false,
		});
		applyEnvironmentOptions(server, {
			AUTO_DETECT_PORT: "true",
			LOGGING: "true",
			HTTP2: "false",
			HELMET: "true",
		});
		expect(server.autoDetectPort).toBe(true);
		expect(server.logging).toBe(true);
		expect(server.http2).toBe(false);
		expect(server.helmet).toBe(true);
	});

	it("keeps the other rate limit defaults when one field is set", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, { RATE_LIMIT_MAX: "12" });
		expect(server.rateLimit).toEqual({
			max: 12,
			timeWindow: "1 minute",
			allowList: ["127.0.0.1", "::1"],
		});
	});

	it("reads a numeric time window as milliseconds", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, { RATE_LIMIT_TIME_WINDOW: "1500" });
		expect(server.rateLimit?.timeWindow).toBe(1500);
	});

	it("turns the rate limit off when RATE_LIMIT is false", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, { RATE_LIMIT: "false" });
		expect(server.rateLimit).toBeUndefined();
	});

	it("keeps the default limit when RATE_LIMIT is true", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, { RATE_LIMIT: "true" });
		expect(server.rateLimit).toEqual({
			max: 1000,
			timeWindow: "1 minute",
			allowList: ["127.0.0.1", "::1"],
		});
	});

	it("rejects other rate limit variables when RATE_LIMIT is false", () => {
		const server = new MockHttp();
		expect(() =>
			applyEnvironmentOptions(server, {
				PORT: "4000",
				RATE_LIMIT: "false",
				RATE_LIMIT_MAX: "10",
			}),
		).toThrow("RATE_LIMIT is false. Remove the other RATE_LIMIT_ variables.");
		expect(server.port).toBe(3000);
		expect(server.rateLimit?.max).toBe(1000);
	});

	it.each([
		[{ HTTPS: "false" }, undefined],
		[{ HTTPS: "true" }, { autoGenerate: true }],
		[{ HTTPS_AUTO_GENERATE: "true" }, { autoGenerate: true }],
		[
			{ HTTPS_CERT: " cert.pem ", HTTPS_KEY: " key.pem " },
			{ cert: "cert.pem", key: "key.pem" },
		],
		[
			{
				HTTPS_CERT: "cert.pem",
				HTTPS_KEY: "key.pem",
				HTTPS_AUTO_GENERATE: "false",
			},
			{ cert: "cert.pem", key: "key.pem", autoGenerate: false },
		],
		[
			{
				HTTPS: "true",
				HTTPS_CERT: "cert.pem",
				HTTPS_KEY: "key.pem",
				HTTPS_AUTO_GENERATE: "true",
			},
			{ cert: "cert.pem", key: "key.pem", autoGenerate: true },
		],
	] as const)("sets HTTPS from %j", (env, expected) => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, { ...env });
		expect(server.https).toEqual(expected);
	});

	it("turns HTTPS on from certificate name variables", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, {
			HTTPS_COMMON_NAME: "mock.example",
			HTTPS_VALIDITY_DAYS: "30",
			HTTPS_KEY_SIZE: "4096",
			HTTPS_ALT_NAMES: "dns:mock.example, ip:::1",
		});
		expect(server.https).toEqual({
			autoGenerate: true,
			certificateOptions: {
				commonName: "mock.example",
				validityDays: 30,
				keySize: 4096,
				altNames: [
					{ type: "dns", value: "mock.example" },
					{ type: "ip", value: "::1" },
				],
			},
		});
	});

	it("rejects a bad variable and does not change earlier options", () => {
		const server = new MockHttp();
		expect(() =>
			applyEnvironmentOptions(server, { PORT: "4000", LOGGING: "no" }),
		).toThrow("LOGGING must be true or false.");
		expect(server.port).toBe(3000);
		expect(server.logging).toBe(true);
	});

	it.each([
		["PORT", "nope", "PORT must be an integer."],
		["PORT", "70000", "PORT must be an integer from 0 to 65535."],
		["PORT", "99999999999999999999", "PORT must be a safe integer."],
		["RATE_LIMIT_MAX", "0", "RATE_LIMIT_MAX must be an integer of 1 or more."],
		[
			"RATE_LIMIT_TIME_WINDOW",
			"0",
			"RATE_LIMIT_TIME_WINDOW must be 1 or more, or text such as 1 minute.",
		],
		[
			"RATE_LIMIT_TIME_WINDOW",
			"99999999999999999999",
			"RATE_LIMIT_TIME_WINDOW must be 1 or more, or text such as 1 minute.",
		],
		[
			"RATE_LIMIT_ALLOW_LIST",
			",",
			"RATE_LIMIT_ALLOW_LIST must list one or more values.",
		],
		["HTTPS_CERT", "cert.pem", "Set both HTTPS_CERT and HTTPS_KEY."],
		["HTTPS_KEY", "key.pem", "Set both HTTPS_CERT and HTTPS_KEY."],
		[
			"HTTPS_ALT_NAMES",
			"localhost",
			"Each HTTPS_ALT_NAMES item must start with dns: or ip:.",
		],
		[
			"HTTPS_ALT_NAMES",
			"dns:",
			"Each HTTPS_ALT_NAMES item must start with dns: or ip:.",
		],
		[
			"HTTPS_KEY_SIZE",
			"1024",
			"HTTPS_KEY_SIZE must be an integer of 2048 or more.",
		],
		[
			"HTTPS_AUTO_GENERATE",
			"false",
			"HTTPS_AUTO_GENERATE is false. Set HTTPS_CERT and HTTPS_KEY.",
		],
	])("rejects %s=%s", (name, value, message) => {
		const server = new MockHttp();
		expect(() => applyEnvironmentOptions(server, { [name]: value })).toThrow(
			message,
		);
	});

	it.each([
		[{ HTTPS: "false", HTTPS_CERT: "cert.pem", HTTPS_KEY: "key.pem" }],
		[{ HTTPS: "false", HTTPS_AUTO_GENERATE: "true" }],
		[{ HTTPS: "false", HTTPS_COMMON_NAME: "mock.example" }],
	])("rejects HTTPS false with %j", (env) => {
		const server = new MockHttp();
		expect(() => applyEnvironmentOptions(server, env)).toThrow(
			"HTTPS is false. Remove the other HTTPS_ variables.",
		);
		expect(server.https).toBeUndefined();
	});

	it("rejects certificate files together with name variables", () => {
		const server = new MockHttp();
		expect(() =>
			applyEnvironmentOptions(server, {
				HTTPS_CERT: "cert.pem",
				HTTPS_KEY: "key.pem",
				HTTPS_COMMON_NAME: "mock.example",
			}),
		).toThrow(
			"Use certificate files or the name variables. Use only one of those two groups.",
		);
		expect(server.https).toBeUndefined();
	});
});
