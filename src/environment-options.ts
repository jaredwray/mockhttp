import { isIP } from "node:net";
import type { RateLimitPluginOptions } from "@fastify/rate-limit";
import { parse as parseDuration } from "@lukeed/ms";
import type { CertificateOptions } from "./certificate.js";
import type {
	HttpBinOptions,
	HttpsOptions,
	MockHttp,
	SiteDotfiles,
} from "./mock-http.js";

/**
 * Set server options from environment variables on this MockHttp instance.
 * The exported `start()` function calls this function.
 * The constructor and `MockHttp.start()` do not call it.
 */
export function applyEnvironmentOptions(
	server: MockHttp,
	env: NodeJS.ProcessEnv = process.env,
): void {
	const parsed = parseEnvironmentOptions(env);
	assignEnvironmentOptions(server, parsed);
}

type RateLimitUpdate =
	| { kind: "none" }
	| { kind: "off" }
	| { kind: "patch"; value: RateLimitPluginOptions };

type HttpsUpdate =
	| { kind: "none" }
	| { kind: "off" }
	| { kind: "set"; options: HttpsOptions };

type ParsedEnvironment = {
	port?: number;
	host?: string;
	autoDetectPort?: boolean;
	helmet?: boolean;
	staticFiles?: boolean;
	apiDocs?: boolean;
	siteDistPath?: string;
	siteDotfiles?: SiteDotfiles;
	logging?: boolean;
	pluginTimeout?: number;
	http2?: boolean;
	http1?: boolean;
	httpBin?: HttpBinOptions;
	rateLimit: RateLimitUpdate;
	https: HttpsUpdate;
};

const HTTP_BIN_VARIABLES = {
	httpMethods: "MOCKHTTP_HTTP_BIN_HTTP_METHODS",
	redirects: "MOCKHTTP_HTTP_BIN_REDIRECTS",
	requestInspection: "MOCKHTTP_HTTP_BIN_REQUEST_INSPECTION",
	responseInspection: "MOCKHTTP_HTTP_BIN_RESPONSE_INSPECTION",
	statusCodes: "MOCKHTTP_HTTP_BIN_STATUS_CODES",
	responseFormats: "MOCKHTTP_HTTP_BIN_RESPONSE_FORMATS",
	cookies: "MOCKHTTP_HTTP_BIN_COOKIES",
	anything: "MOCKHTTP_HTTP_BIN_ANYTHING",
	auth: "MOCKHTTP_HTTP_BIN_AUTH",
	images: "MOCKHTTP_HTTP_BIN_IMAGES",
	dynamicData: "MOCKHTTP_HTTP_BIN_DYNAMIC_DATA",
	bins: "MOCKHTTP_HTTP_BIN_BINS",
} satisfies Record<keyof HttpBinOptions, string>;

const HOST_NAME = /^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*$/;

function parseEnvironmentOptions(env: NodeJS.ProcessEnv): ParsedEnvironment {
	return {
		port: readPort(env),
		host: readRaw(env, "HOST"),
		autoDetectPort: readLenientBoolean(env, "AUTO_DETECT_PORT"),
		helmet: readBoolean(env, "MOCKHTTP_HELMET"),
		staticFiles: readBoolean(env, "MOCKHTTP_STATIC_FILES"),
		apiDocs: readBoolean(env, "MOCKHTTP_API_DOCS"),
		siteDistPath: readRaw(env, "MOCKHTTP_SITE_DIST_PATH"),
		siteDotfiles: readSiteDotfiles(env, "MOCKHTTP_SITE_DOTFILES"),
		logging: readLenientBoolean(env, "LOGGING"),
		pluginTimeout: readInteger(env, "MOCKHTTP_PLUGIN_TIMEOUT", 0),
		http2: readLenientBoolean(env, "HTTP2"),
		http1: readBoolean(env, "MOCKHTTP_HTTP1"),
		httpBin: parseHttpBin(env),
		rateLimit: parseRateLimit(env),
		https: parseHttps(env),
	};
}

function assignEnvironmentOptions(
	server: MockHttp,
	parsed: ParsedEnvironment,
): void {
	if (parsed.port !== undefined) {
		server.port = parsed.port;
	}
	if (parsed.host !== undefined) {
		server.host = parsed.host;
	}
	if (parsed.autoDetectPort !== undefined) {
		server.autoDetectPort = parsed.autoDetectPort;
	}
	if (parsed.helmet !== undefined) {
		server.helmet = parsed.helmet;
	}
	if (parsed.staticFiles !== undefined) {
		server.staticFiles = parsed.staticFiles;
	}
	if (parsed.apiDocs !== undefined) {
		server.apiDocs = parsed.apiDocs;
	}
	if (parsed.siteDistPath !== undefined) {
		server.siteDistPath = parsed.siteDistPath;
	}
	if (parsed.siteDotfiles !== undefined) {
		server.siteDotfiles = parsed.siteDotfiles;
	}
	if (parsed.logging !== undefined) {
		server.logging = parsed.logging;
	}
	if (parsed.pluginTimeout !== undefined) {
		server.pluginTimeout = parsed.pluginTimeout;
	}
	if (parsed.http2 !== undefined) {
		server.http2 = parsed.http2;
	}
	if (parsed.http1 !== undefined) {
		server.http1 = parsed.http1;
	}
	if (parsed.httpBin !== undefined) {
		server.httpBin = { ...server.httpBin, ...parsed.httpBin };
	}
	if (parsed.rateLimit.kind === "off") {
		server.rateLimit = undefined;
	} else if (parsed.rateLimit.kind === "patch") {
		server.rateLimit = { ...server.rateLimit, ...parsed.rateLimit.value };
	}
	if (parsed.https.kind === "off") {
		server.https = false;
	} else if (parsed.https.kind === "set") {
		server.https = parsed.https.options;
	}
}

function parseHttpBin(env: NodeJS.ProcessEnv): HttpBinOptions | undefined {
	const patch: HttpBinOptions = {};
	let found = false;
	for (const [key, name] of Object.entries(HTTP_BIN_VARIABLES) as Array<
		[keyof HttpBinOptions, string]
	>) {
		const value = readBoolean(env, name);
		if (value !== undefined) {
			patch[key] = value;
			found = true;
		}
	}
	if (!found) {
		return undefined;
	}
	return patch;
}

function parseRateLimit(env: NodeJS.ProcessEnv): RateLimitUpdate {
	// The off switch wins. The function does not read the other variables.
	if (readBoolean(env, "MOCKHTTP_RATE_LIMIT") === false) {
		return { kind: "off" };
	}

	const patch: RateLimitPluginOptions = {};
	const max = readInteger(env, "MOCKHTTP_RATE_LIMIT_MAX", 1);
	const timeWindow = readTimeWindow(env, "MOCKHTTP_RATE_LIMIT_TIME_WINDOW");
	const allowList = readAllowList(env, "MOCKHTTP_RATE_LIMIT_ALLOW_LIST");
	const cache = readInteger(env, "MOCKHTTP_RATE_LIMIT_CACHE", 1);
	const ban = readInteger(env, "MOCKHTTP_RATE_LIMIT_BAN", -1);
	const skipOnError = readBoolean(env, "MOCKHTTP_RATE_LIMIT_SKIP_ON_ERROR");
	const continueExceeding = readBoolean(
		env,
		"MOCKHTTP_RATE_LIMIT_CONTINUE_EXCEEDING",
	);
	const enableDraftSpec = readBoolean(
		env,
		"MOCKHTTP_RATE_LIMIT_ENABLE_DRAFT_SPEC",
	);

	if (max !== undefined) {
		patch.max = max;
	}
	if (timeWindow !== undefined) {
		patch.timeWindow = timeWindow;
	}
	if (allowList !== undefined) {
		patch.allowList = allowList;
	}
	if (cache !== undefined) {
		patch.cache = cache;
	}
	if (ban !== undefined) {
		patch.ban = ban;
	}
	if (skipOnError !== undefined) {
		patch.skipOnError = skipOnError;
	}
	if (continueExceeding !== undefined) {
		patch.continueExceeding = continueExceeding;
	}
	if (enableDraftSpec !== undefined) {
		patch.enableDraftSpec = enableDraftSpec;
	}

	if (Object.keys(patch).length === 0) {
		return { kind: "none" };
	}
	return { kind: "patch", value: patch };
}

function parseHttps(env: NodeJS.ProcessEnv): HttpsUpdate {
	// The off switch wins. The function does not read the other variables.
	const enabled = readBoolean(env, "MOCKHTTP_HTTPS");
	if (enabled === false) {
		return { kind: "off" };
	}

	const cert = readRaw(env, "MOCKHTTP_HTTPS_CERT");
	const key = readRaw(env, "MOCKHTTP_HTTPS_KEY");
	const autoGenerate = readBoolean(env, "MOCKHTTP_HTTPS_AUTO_GENERATE");
	const certificateOptions = parseCertificateOptions(env);
	const hasCert = cert !== undefined;
	const hasKey = key !== undefined;
	const hasOptions = certificateOptions !== undefined;

	if (hasCert !== hasKey) {
		throw new Error("Set both MOCKHTTP_HTTPS_CERT and MOCKHTTP_HTTPS_KEY.");
	}

	if (hasCert && hasOptions) {
		throw new Error(
			"Use certificate files or the name variables. Use only one of those two groups.",
		);
	}

	if (cert !== undefined && key !== undefined) {
		const options: HttpsOptions = { cert, key };
		if (autoGenerate !== undefined) {
			options.autoGenerate = autoGenerate;
		}
		return { kind: "set", options };
	}

	if (autoGenerate === false) {
		throw new Error(
			"MOCKHTTP_HTTPS_AUTO_GENERATE is false. Set MOCKHTTP_HTTPS_CERT and MOCKHTTP_HTTPS_KEY.",
		);
	}

	if (enabled === true || autoGenerate === true || hasOptions) {
		const options: HttpsOptions = { autoGenerate: true };
		if (certificateOptions !== undefined) {
			options.certificateOptions = certificateOptions;
		}
		return { kind: "set", options };
	}

	return { kind: "none" };
}

function parseCertificateOptions(
	env: NodeJS.ProcessEnv,
): CertificateOptions | undefined {
	const options: CertificateOptions = {};
	const commonName = readRaw(env, "MOCKHTTP_HTTPS_COMMON_NAME");
	const validityDays = readInteger(
		env,
		"MOCKHTTP_HTTPS_VALIDITY_DAYS",
		1,
		36500,
	);
	const keySize = readInteger(env, "MOCKHTTP_HTTPS_KEY_SIZE", 2048, 8192);
	const altNames = readAltNames(env, "MOCKHTTP_HTTPS_ALT_NAMES");
	if (commonName !== undefined) {
		options.commonName = commonName;
	}
	if (validityDays !== undefined) {
		options.validityDays = validityDays;
	}
	if (keySize !== undefined) {
		options.keySize = keySize;
	}
	if (altNames !== undefined) {
		options.altNames = altNames;
	}
	if (Object.keys(options).length === 0) {
		return undefined;
	}
	return options;
}

function readAltNames(
	env: NodeJS.ProcessEnv,
	name: string,
): CertificateOptions["altNames"] | undefined {
	const items = readCsv(env, name);
	if (items === undefined) {
		return undefined;
	}
	return items.map((item) => {
		const separator = item.indexOf(":");
		const type = separator === -1 ? "" : item.slice(0, separator);
		const value = item.slice(separator + 1).trim();
		if (type !== "dns" && type !== "ip") {
			throw new Error(`Each ${name} item must start with dns: or ip:.`);
		}
		if (value === "") {
			throw new Error(`Each ${name} item must have a name after dns: or ip:.`);
		}
		if (type === "dns" && !HOST_NAME.test(value)) {
			throw new Error(
				`Each dns: item in ${name} must be a host name. Use ASCII letters, digits, hyphens, and dots.`,
			);
		}
		if (type === "ip" && isIP(value) === 0) {
			throw new Error(`Each ip: item in ${name} must be an IP address.`);
		}
		return { type, value };
	});
}

function readAllowList(
	env: NodeJS.ProcessEnv,
	name: string,
): string[] | undefined {
	const items = readCsv(env, name);
	if (items === undefined) {
		return undefined;
	}
	for (const item of items) {
		if (isIP(item) === 0) {
			throw new Error(
				`Each ${name} item must be one IP address. Do not use a CIDR range.`,
			);
		}
	}
	return items;
}

function readSiteDotfiles(
	env: NodeJS.ProcessEnv,
	name: string,
): SiteDotfiles | undefined {
	const value = readRaw(env, name)?.toLowerCase();
	if (value === undefined) {
		return undefined;
	}
	if (value !== "allow" && value !== "deny" && value !== "ignore") {
		throw new Error(`${name} must be allow, deny, or ignore.`);
	}
	return value;
}

function readRaw(env: NodeJS.ProcessEnv, name: string): string | undefined {
	const value = env[name];
	if (value === undefined) {
		return undefined;
	}
	const trimmed = value.trim();
	if (trimmed === "") {
		return undefined;
	}
	return trimmed;
}

function parseBoolean(value: string): boolean | undefined {
	const text = value.toLowerCase();
	if (text === "true") {
		return true;
	}
	if (text === "false") {
		return false;
	}
	return undefined;
}

function readBoolean(
	env: NodeJS.ProcessEnv,
	name: string,
): boolean | undefined {
	const value = readRaw(env, name);
	if (value === undefined) {
		return undefined;
	}
	const parsed = parseBoolean(value);
	if (parsed === undefined) {
		throw new Error(`${name} must be true or false.`);
	}
	return parsed;
}

/**
 * Read a boolean variable that existed before the `MOCKHTTP_` variables.
 * Text that is not a boolean had no effect then, so it does not throw now.
 * The function writes one warning to stderr for that text.
 */
function readLenientBoolean(
	env: NodeJS.ProcessEnv,
	name: string,
): boolean | undefined {
	const value = readRaw(env, name);
	if (value === undefined) {
		return undefined;
	}
	const parsed = parseBoolean(value);
	if (parsed === undefined) {
		console.warn(`${name} is not true or false. The server ignores it.`);
	}
	return parsed;
}

/**
 * Read `PORT` with `Number.parseInt`. The server did this before the
 * `MOCKHTTP_` variables. `3000.0` and `3000abc` give port 3000.
 */
function readPort(env: NodeJS.ProcessEnv): number | undefined {
	const value = readRaw(env, "PORT");
	if (value === undefined) {
		return undefined;
	}
	const parsed = Number.parseInt(value, 10);
	if (Number.isNaN(parsed)) {
		throw new Error("PORT must be an integer.");
	}
	return checkRange("PORT", parsed, 0, 65535);
}

function readInteger(
	env: NodeJS.ProcessEnv,
	name: string,
	minimum: number,
	maximum?: number,
): number | undefined {
	const value = readRaw(env, name);
	if (value === undefined) {
		return undefined;
	}
	if (!/^-?\d+$/.test(value)) {
		throw new Error(`${name} must be an integer.`);
	}
	const parsed = Number(value);
	if (!Number.isSafeInteger(parsed)) {
		throw new Error(`${name} must be a safe integer.`);
	}
	return checkRange(name, parsed, minimum, maximum);
}

function checkRange(
	name: string,
	value: number,
	minimum: number,
	maximum?: number,
): number {
	if (value < minimum || (maximum !== undefined && value > maximum)) {
		if (maximum === undefined) {
			throw new Error(`${name} must be an integer of ${minimum} or more.`);
		}
		throw new Error(
			`${name} must be an integer from ${minimum} to ${maximum}.`,
		);
	}
	return value;
}

/**
 * Read a time window. An integer is a number of milliseconds.
 * Other text must be a duration that `@lukeed/ms` can parse, because the
 * rate limit plugin parses the text with that package.
 */
function readTimeWindow(
	env: NodeJS.ProcessEnv,
	name: string,
): number | string | undefined {
	const value = readRaw(env, name);
	if (value === undefined) {
		return undefined;
	}
	const isInteger = /^\d+$/.test(value);
	const milliseconds = isInteger ? Number(value) : (parseDuration(value) ?? 0);
	if (!(milliseconds > 0 && milliseconds <= Number.MAX_SAFE_INTEGER)) {
		throw new Error(`${name} must be 1 or more, or text such as 1 minute.`);
	}
	return isInteger ? milliseconds : value;
}

function readCsv(env: NodeJS.ProcessEnv, name: string): string[] | undefined {
	const value = readRaw(env, name);
	if (value === undefined) {
		return undefined;
	}
	const items = value
		.split(",")
		.map((item) => item.trim())
		.filter((item) => item !== "");
	if (items.length === 0) {
		throw new Error(`${name} must list one or more values.`);
	}
	return items;
}
