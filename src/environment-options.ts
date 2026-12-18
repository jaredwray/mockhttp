import type { RateLimitPluginOptions } from "@fastify/rate-limit";
import type { CertificateOptions } from "./certificate.js";
import type { HttpBinOptions, HttpsOptions, MockHttp } from "./mock-http.js";

/**
 * Set server options from environment variables on this MockHttp instance.
 * `start()` calls this function. The constructor does not call it.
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
	logging?: boolean;
	pluginTimeout?: number;
	http2?: boolean;
	http1?: boolean;
	httpBin?: HttpBinOptions;
	rateLimit: RateLimitUpdate;
	https: HttpsUpdate;
};

const HTTP_BIN_VARIABLES: ReadonlyArray<
	readonly [string, keyof HttpBinOptions]
> = [
	["HTTP_BIN_HTTP_METHODS", "httpMethods"],
	["HTTP_BIN_REDIRECTS", "redirects"],
	["HTTP_BIN_REQUEST_INSPECTION", "requestInspection"],
	["HTTP_BIN_RESPONSE_INSPECTION", "responseInspection"],
	["HTTP_BIN_STATUS_CODES", "statusCodes"],
	["HTTP_BIN_RESPONSE_FORMATS", "responseFormats"],
	["HTTP_BIN_COOKIES", "cookies"],
	["HTTP_BIN_ANYTHING", "anything"],
	["HTTP_BIN_AUTH", "auth"],
	["HTTP_BIN_IMAGES", "images"],
	["HTTP_BIN_DYNAMIC_DATA", "dynamicData"],
	["HTTP_BIN_BINS", "bins"],
];

function parseEnvironmentOptions(env: NodeJS.ProcessEnv): ParsedEnvironment {
	return {
		port: readInteger(env, "PORT", 0, 65535),
		host: readRaw(env, "HOST"),
		autoDetectPort: readBoolean(env, "AUTO_DETECT_PORT"),
		helmet: readBoolean(env, "HELMET"),
		staticFiles: readBoolean(env, "STATIC_FILES"),
		apiDocs: readBoolean(env, "API_DOCS"),
		siteDistPath: readRaw(env, "SITE_DIST_PATH"),
		logging: readBoolean(env, "LOGGING"),
		pluginTimeout: readInteger(env, "PLUGIN_TIMEOUT", 0),
		http2: readBoolean(env, "HTTP2"),
		http1: readBoolean(env, "HTTP1"),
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
	for (const [name, key] of HTTP_BIN_VARIABLES) {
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
	const enabled = readBoolean(env, "RATE_LIMIT");
	const patch: RateLimitPluginOptions = {};
	const max = readInteger(env, "RATE_LIMIT_MAX", 1);
	const timeWindow = readTimeWindow(env, "RATE_LIMIT_TIME_WINDOW");
	const allowList = readCsv(env, "RATE_LIMIT_ALLOW_LIST");
	const cache = readInteger(env, "RATE_LIMIT_CACHE", 0);
	const ban = readInteger(env, "RATE_LIMIT_BAN", -1);
	const skipOnError = readBoolean(env, "RATE_LIMIT_SKIP_ON_ERROR");
	const continueExceeding = readBoolean(env, "RATE_LIMIT_CONTINUE_EXCEEDING");
	const enableDraftSpec = readBoolean(env, "RATE_LIMIT_ENABLE_DRAFT_SPEC");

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

	const hasPatch = Object.keys(patch).length > 0;
	if (enabled === false) {
		if (hasPatch) {
			throw new Error(
				"RATE_LIMIT is false. Remove the other RATE_LIMIT_ variables.",
			);
		}
		return { kind: "off" };
	}
	if (!hasPatch) {
		return { kind: "none" };
	}
	return { kind: "patch", value: patch };
}

function parseHttps(env: NodeJS.ProcessEnv): HttpsUpdate {
	const enabled = readBoolean(env, "HTTPS");
	const cert = readRaw(env, "HTTPS_CERT");
	const key = readRaw(env, "HTTPS_KEY");
	const autoGenerate = readBoolean(env, "HTTPS_AUTO_GENERATE");
	const certificateOptions = parseCertificateOptions(env);
	const hasCert = cert !== undefined;
	const hasKey = key !== undefined;
	const hasMaterial = hasCert || hasKey;
	const hasOptions = certificateOptions !== undefined;

	if (enabled === false) {
		if (hasMaterial || autoGenerate !== undefined || hasOptions) {
			throw new Error("HTTPS is false. Remove the other HTTPS_ variables.");
		}
		return { kind: "off" };
	}

	if (hasCert !== hasKey) {
		throw new Error("Set both HTTPS_CERT and HTTPS_KEY.");
	}

	if (hasMaterial && hasOptions) {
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
			"HTTPS_AUTO_GENERATE is false. Set HTTPS_CERT and HTTPS_KEY.",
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
	const commonName = readRaw(env, "HTTPS_COMMON_NAME");
	const validityDays = readInteger(env, "HTTPS_VALIDITY_DAYS", 1);
	const keySize = readInteger(env, "HTTPS_KEY_SIZE", 2048);
	const altNames = readAltNames(env);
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
): CertificateOptions["altNames"] | undefined {
	const items = readCsv(env, "HTTPS_ALT_NAMES");
	if (items === undefined) {
		return undefined;
	}
	return items.map((item) => {
		const separator = item.indexOf(":");
		const type = separator === -1 ? "" : item.slice(0, separator);
		const name = separator === -1 ? "" : item.slice(separator + 1).trim();
		if (type !== "dns" && type !== "ip") {
			throw new Error("Each HTTPS_ALT_NAMES item must start with dns: or ip:.");
		}
		if (name === "") {
			throw new Error("Each HTTPS_ALT_NAMES item must start with dns: or ip:.");
		}
		return { type, value: name };
	});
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

function readBoolean(
	env: NodeJS.ProcessEnv,
	name: string,
): boolean | undefined {
	const value = readRaw(env, name);
	if (value === undefined) {
		return undefined;
	}
	if (value === "true") {
		return true;
	}
	if (value === "false") {
		return false;
	}
	throw new Error(`${name} must be true or false.`);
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
	if (parsed < minimum || (maximum !== undefined && parsed > maximum)) {
		if (maximum === undefined) {
			throw new Error(`${name} must be an integer of ${minimum} or more.`);
		}
		throw new Error(
			`${name} must be an integer from ${minimum} to ${maximum}.`,
		);
	}
	return parsed;
}

function readTimeWindow(
	env: NodeJS.ProcessEnv,
	name: string,
): number | string | undefined {
	const value = readRaw(env, name);
	if (value === undefined) {
		return undefined;
	}
	if (/^-?\d+$/.test(value)) {
		const parsed = Number(value);
		if (!Number.isSafeInteger(parsed) || parsed < 1) {
			throw new Error(`${name} must be 1 or more, or text such as 1 minute.`);
		}
		return parsed;
	}
	return value;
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
