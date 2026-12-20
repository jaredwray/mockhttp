import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyEnvironmentOptions } from "../src/environment-options.js";
import { MockHttp } from "../src/mock-http.js";

describe("applyEnvironmentOptions", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("keeps the defaults when no variable is set", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, {});
		expect(server.port).toBe(3000);
		expect(server.host).toBe("0.0.0.0");
		expect(server.autoDetectPort).toBe(true);
		expect(server.helmet).toBe(true);
		expect(server.staticFiles).toBe(true);
		expect(server.apiDocs).toBe(true);
		expect(server.siteDotfiles).toBe("ignore");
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

	it("applies each scalar option", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, {
			PORT: "8080",
			HOST: "  127.0.0.1  ",
			AUTO_DETECT_PORT: "false",
			MOCKHTTP_HELMET: "false",
			MOCKHTTP_STATIC_FILES: "false",
			MOCKHTTP_API_DOCS: "false",
			MOCKHTTP_SITE_DIST_PATH: "./site-from-env",
			MOCKHTTP_SITE_DOTFILES: " Allow ",
			LOGGING: "false",
			MOCKHTTP_PLUGIN_TIMEOUT: "0",
			HTTP2: "true",
			MOCKHTTP_HTTP1: "false",
			MOCKHTTP_RATE_LIMIT_MAX: "25",
			MOCKHTTP_RATE_LIMIT_TIME_WINDOW: "1 minute",
			MOCKHTTP_RATE_LIMIT_ALLOW_LIST: "127.0.0.1, ::1, 10.0.0.8",
			MOCKHTTP_RATE_LIMIT_CACHE: "10",
			MOCKHTTP_RATE_LIMIT_BAN: "-1",
			MOCKHTTP_RATE_LIMIT_SKIP_ON_ERROR: "true",
			MOCKHTTP_RATE_LIMIT_CONTINUE_EXCEEDING: "true",
			MOCKHTTP_RATE_LIMIT_ENABLE_DRAFT_SPEC: "true",
		});
		expect(server.port).toBe(8080);
		expect(server.host).toBe("127.0.0.1");
		expect(server.autoDetectPort).toBe(false);
		expect(server.helmet).toBe(false);
		expect(server.staticFiles).toBe(false);
		expect(server.apiDocs).toBe(false);
		expect(server.siteDistPath).toBe(path.resolve("./site-from-env"));
		expect(server.siteDotfiles).toBe("allow");
		expect(server.logging).toBe(false);
		expect(server.pluginTimeout).toBe(0);
		expect(server.http2).toBe(true);
		expect(server.http1).toBe(false);
		expect(server.rateLimit).toEqual({
			max: 25,
			timeWindow: "1 minute",
			allowList: ["127.0.0.1", "::1", "10.0.0.8"],
			cache: 10,
			ban: -1,
			skipOnError: true,
			continueExceeding: true,
			enableDraftSpec: true,
		});
	});

	it.each([
		["MOCKHTTP_HTTP_BIN_HTTP_METHODS", "httpMethods"],
		["MOCKHTTP_HTTP_BIN_REDIRECTS", "redirects"],
		["MOCKHTTP_HTTP_BIN_REQUEST_INSPECTION", "requestInspection"],
		["MOCKHTTP_HTTP_BIN_RESPONSE_INSPECTION", "responseInspection"],
		["MOCKHTTP_HTTP_BIN_STATUS_CODES", "statusCodes"],
		["MOCKHTTP_HTTP_BIN_RESPONSE_FORMATS", "responseFormats"],
		["MOCKHTTP_HTTP_BIN_COOKIES", "cookies"],
		["MOCKHTTP_HTTP_BIN_ANYTHING", "anything"],
		["MOCKHTTP_HTTP_BIN_AUTH", "auth"],
		["MOCKHTTP_HTTP_BIN_IMAGES", "images"],
		["MOCKHTTP_HTTP_BIN_DYNAMIC_DATA", "dynamicData"],
		["MOCKHTTP_HTTP_BIN_BINS", "bins"],
	])("turns off only the %s route group", (name, key) => {
		const server = new MockHttp();
		const expected = { ...server.httpBin, [key]: false };
		applyEnvironmentOptions(server, { [name]: "false" });
		expect(server.httpBin).toEqual(expected);
	});

	it.each([
		["true", true],
		["True", true],
		["TRUE", true],
		["false", false],
		["False", false],
		["FALSE", false],
	])("lets %s override the current boolean values", (text, expected) => {
		const server = new MockHttp({
			autoDetectPort: !expected,
			logging: !expected,
			http2: !expected,
			helmet: !expected,
		});
		applyEnvironmentOptions(server, {
			AUTO_DETECT_PORT: text,
			LOGGING: text,
			HTTP2: text,
			MOCKHTTP_HELMET: text,
		});
		expect(server.autoDetectPort).toBe(expected);
		expect(server.logging).toBe(expected);
		expect(server.http2).toBe(expected);
		expect(server.helmet).toBe(expected);
	});

	it.each([
		["LOGGING", "0"],
		["HTTP2", "yes"],
		["AUTO_DETECT_PORT", "off"],
	])("writes one warning and keeps the option for %s=%s", (name, value) => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const server = new MockHttp({
			logging: false,
			http2: true,
			autoDetectPort: false,
		});
		applyEnvironmentOptions(server, { [name]: value });
		expect(warn.mock.calls).toEqual([
			[`${name} is not true or false. The server ignores it.`],
		]);
		expect(server.logging).toBe(false);
		expect(server.http2).toBe(true);
		expect(server.autoDetectPort).toBe(false);
	});

	it.each([
		["3000.0", 3000],
		["3000abc", 3000],
	])("reads the integer prefix of PORT=%s", (value, expected) => {
		const server = new MockHttp({ port: 9 });
		applyEnvironmentOptions(server, { PORT: value });
		expect(server.port).toBe(expected);
	});

	it("keeps the other rate limit defaults when one field is set", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, { MOCKHTTP_RATE_LIMIT_MAX: "12" });
		expect(server.rateLimit).toEqual({
			max: 12,
			timeWindow: "1 minute",
			allowList: ["127.0.0.1", "::1"],
		});
	});

	it("reads a numeric time window as milliseconds", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, {
			MOCKHTTP_RATE_LIMIT_TIME_WINDOW: "1500",
		});
		expect(server.rateLimit?.timeWindow).toBe(1500);
	});

	it("turns the rate limit off and does not read the other rate limit variables", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, {
			MOCKHTTP_RATE_LIMIT: "false",
			MOCKHTTP_RATE_LIMIT_MAX: "10",
			MOCKHTTP_RATE_LIMIT_ALLOW_LIST: "172.17.0.0/16",
		});
		expect(server.rateLimit).toBeUndefined();
	});

	it("keeps the default limit when MOCKHTTP_RATE_LIMIT is true", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, { MOCKHTTP_RATE_LIMIT: "true" });
		expect(server.rateLimit).toEqual({
			max: 1000,
			timeWindow: "1 minute",
			allowList: ["127.0.0.1", "::1"],
		});
	});

	it.each([
		[{ MOCKHTTP_HTTPS: "true" }, { autoGenerate: true }],
		[{ MOCKHTTP_HTTPS_AUTO_GENERATE: "true" }, { autoGenerate: true }],
		[
			{
				MOCKHTTP_HTTPS_CERT: " cert.pem ",
				MOCKHTTP_HTTPS_KEY: " key.pem ",
			},
			{ cert: "cert.pem", key: "key.pem" },
		],
		[
			{
				MOCKHTTP_HTTPS_CERT: "cert.pem",
				MOCKHTTP_HTTPS_KEY: "key.pem",
				MOCKHTTP_HTTPS_AUTO_GENERATE: "false",
			},
			{ cert: "cert.pem", key: "key.pem", autoGenerate: false },
		],
		[
			{
				MOCKHTTP_HTTPS: "true",
				MOCKHTTP_HTTPS_CERT: "cert.pem",
				MOCKHTTP_HTTPS_KEY: "key.pem",
				MOCKHTTP_HTTPS_AUTO_GENERATE: "true",
			},
			{ cert: "cert.pem", key: "key.pem", autoGenerate: true },
		],
		[
			{ MOCKHTTP_HTTPS_VALIDITY_DAYS: "30" },
			{ autoGenerate: true, certificateOptions: { validityDays: 30 } },
		],
		[
			{
				MOCKHTTP_HTTPS: "false",
				MOCKHTTP_HTTPS_CERT: "cert.pem",
				MOCKHTTP_HTTPS_AUTO_GENERATE: "true",
				MOCKHTTP_HTTPS_VALIDITY_DAYS: "30",
			},
			undefined,
		],
	] as const)("sets HTTPS from %j", (env, expected) => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, { ...env });
		expect(server.https).toEqual(expected);
	});

	it("turns HTTPS on from certificate name variables", () => {
		const server = new MockHttp();
		applyEnvironmentOptions(server, {
			MOCKHTTP_HTTPS_COMMON_NAME: "mock.example",
			MOCKHTTP_HTTPS_VALIDITY_DAYS: "30",
			MOCKHTTP_HTTPS_KEY_SIZE: "4096",
			MOCKHTTP_HTTPS_ALT_NAMES: "dns:mock.example, ip:::1",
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
			applyEnvironmentOptions(server, {
				PORT: "4000",
				MOCKHTTP_HELMET: "no",
			}),
		).toThrow("MOCKHTTP_HELMET must be true or false.");
		expect(server.port).toBe(3000);
		expect(server.helmet).toBe(true);
	});

	const timeWindowMessage =
		"MOCKHTTP_RATE_LIMIT_TIME_WINDOW must be 1 or more, or text such as 1 minute.";
	const allowListMessage =
		"Each MOCKHTTP_RATE_LIMIT_ALLOW_LIST item must be one IP address. Do not use a CIDR range.";
	const hostNameMessage =
		"Each dns: item in MOCKHTTP_HTTPS_ALT_NAMES must be a host name. Use ASCII letters, digits, hyphens, and dots.";

	it.each([
		["PORT", "nope", "PORT must be an integer."],
		["PORT", "-1", "PORT must be an integer from 0 to 65535."],
		["PORT", "70000", "PORT must be an integer from 0 to 65535."],
		[
			"MOCKHTTP_SITE_DOTFILES",
			"true",
			"MOCKHTTP_SITE_DOTFILES must be allow, deny, or ignore.",
		],
		[
			"MOCKHTTP_PLUGIN_TIMEOUT",
			"-1",
			"MOCKHTTP_PLUGIN_TIMEOUT must be an integer of 0 or more.",
		],
		[
			"MOCKHTTP_RATE_LIMIT_MAX",
			"25abc",
			"MOCKHTTP_RATE_LIMIT_MAX must be an integer.",
		],
		[
			"MOCKHTTP_RATE_LIMIT_MAX",
			"0",
			"MOCKHTTP_RATE_LIMIT_MAX must be an integer of 1 or more.",
		],
		[
			"MOCKHTTP_RATE_LIMIT_MAX",
			"99999999999999999999",
			"MOCKHTTP_RATE_LIMIT_MAX must be a safe integer.",
		],
		["MOCKHTTP_RATE_LIMIT_TIME_WINDOW", "0", timeWindowMessage],
		[
			"MOCKHTTP_RATE_LIMIT_TIME_WINDOW",
			"99999999999999999999",
			timeWindowMessage,
		],
		["MOCKHTTP_RATE_LIMIT_TIME_WINDOW", "1m30s", timeWindowMessage],
		["MOCKHTTP_RATE_LIMIT_TIME_WINDOW", "one minute", timeWindowMessage],
		["MOCKHTTP_RATE_LIMIT_TIME_WINDOW", "0 minutes", timeWindowMessage],
		["MOCKHTTP_RATE_LIMIT_TIME_WINDOW", "-1 minute", timeWindowMessage],
		["MOCKHTTP_RATE_LIMIT_TIME_WINDOW", "forever", timeWindowMessage],
		[
			"MOCKHTTP_RATE_LIMIT_ALLOW_LIST",
			",",
			"MOCKHTTP_RATE_LIMIT_ALLOW_LIST must list one or more values.",
		],
		["MOCKHTTP_RATE_LIMIT_ALLOW_LIST", "172.17.0.0/16", allowListMessage],
		[
			"MOCKHTTP_RATE_LIMIT_CACHE",
			"0",
			"MOCKHTTP_RATE_LIMIT_CACHE must be an integer of 1 or more.",
		],
		[
			"MOCKHTTP_RATE_LIMIT_BAN",
			"-2",
			"MOCKHTTP_RATE_LIMIT_BAN must be an integer of -1 or more.",
		],
		[
			"MOCKHTTP_HTTPS_CERT",
			"cert.pem",
			"Set both MOCKHTTP_HTTPS_CERT and MOCKHTTP_HTTPS_KEY.",
		],
		[
			"MOCKHTTP_HTTPS_KEY",
			"key.pem",
			"Set both MOCKHTTP_HTTPS_CERT and MOCKHTTP_HTTPS_KEY.",
		],
		[
			"MOCKHTTP_HTTPS_ALT_NAMES",
			"localhost",
			"Each MOCKHTTP_HTTPS_ALT_NAMES item must start with dns: or ip:.",
		],
		[
			"MOCKHTTP_HTTPS_ALT_NAMES",
			"dns:",
			"Each MOCKHTTP_HTTPS_ALT_NAMES item must have a name after dns: or ip:.",
		],
		["MOCKHTTP_HTTPS_ALT_NAMES", "dns:mock_example", hostNameMessage],
		["MOCKHTTP_HTTPS_ALT_NAMES", "dns:möck.example", hostNameMessage],
		["MOCKHTTP_HTTPS_ALT_NAMES", "dns:mock..example", hostNameMessage],
		[
			"MOCKHTTP_HTTPS_ALT_NAMES",
			"ip:mock.example",
			"Each ip: item in MOCKHTTP_HTTPS_ALT_NAMES must be an IP address.",
		],
		[
			"MOCKHTTP_HTTPS_VALIDITY_DAYS",
			"0",
			"MOCKHTTP_HTTPS_VALIDITY_DAYS must be an integer from 1 to 36500.",
		],
		[
			"MOCKHTTP_HTTPS_VALIDITY_DAYS",
			"36501",
			"MOCKHTTP_HTTPS_VALIDITY_DAYS must be an integer from 1 to 36500.",
		],
		[
			"MOCKHTTP_HTTPS_KEY_SIZE",
			"1024",
			"MOCKHTTP_HTTPS_KEY_SIZE must be an integer from 2048 to 8192.",
		],
		[
			"MOCKHTTP_HTTPS_KEY_SIZE",
			"8193",
			"MOCKHTTP_HTTPS_KEY_SIZE must be an integer from 2048 to 8192.",
		],
		[
			"MOCKHTTP_HTTPS_AUTO_GENERATE",
			"false",
			"MOCKHTTP_HTTPS_AUTO_GENERATE is false. Set MOCKHTTP_HTTPS_CERT and MOCKHTTP_HTTPS_KEY.",
		],
	])("rejects %s=%s", (name, value, message) => {
		const server = new MockHttp();
		expect(() => applyEnvironmentOptions(server, { [name]: value })).toThrow(
			message,
		);
	});

	it("rejects certificate files together with name variables", () => {
		const server = new MockHttp();
		expect(() =>
			applyEnvironmentOptions(server, {
				MOCKHTTP_HTTPS_CERT: "cert.pem",
				MOCKHTTP_HTTPS_KEY: "key.pem",
				MOCKHTTP_HTTPS_COMMON_NAME: "mock.example",
			}),
		).toThrow(
			"Use certificate files or the name variables. Use only one of those two groups.",
		);
		expect(server.https).toBeUndefined();
	});
});
