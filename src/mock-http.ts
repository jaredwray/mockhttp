import { existsSync } from "node:fs";
import * as fsPromises from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fastifyCookie from "@fastify/cookie";
import fastifyHelmet from "@fastify/helmet";
import fastifyRateLimit, {
	type RateLimitPluginOptions,
} from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import { fastifySwagger } from "@fastify/swagger";
import { detect } from "detect-port";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { Hookified, type HookifiedOptions } from "hookified";
import type { BinHealth } from "./bin-store-diagnostics.js";
import { type CertificateOptions, generateCertificate } from "./certificate.js";
import { getFastifyConfig } from "./fastify-config.js";
import { MockHttpBins } from "./mock-http-bins.js";
import { anythingRoute } from "./routes/anything/index.js";
import {
	basicAuthRoute,
	bearerAuthRoute,
	digestAuthRoute,
	hiddenBasicAuthRoute,
} from "./routes/auth/index.js";
import { binsCaptureRoute } from "./routes/bins/capture.js";
import { binsManagementRoute } from "./routes/bins/management.js";
import {
	deleteCookieRoute,
	getCookiesRoute,
	postCookieRoute,
} from "./routes/cookies/index.js";
import {
	base64Route,
	bytesRoute,
	delayRoute,
	dripRoute,
	linksRoute,
	rangeRoute,
	streamBytesRoute,
	streamRoute,
	uuidRoute,
} from "./routes/dynamic-data/index.js";
import { checkMemoryBinStore, healthRoute } from "./routes/health.js";
import {
	deleteRoute,
	getRoute,
	patchRoute,
	postRoute,
	putRoute,
} from "./routes/http-methods/index.js";
import { imageRoutes } from "./routes/images/index.js";
import {
	absoluteRedirectRoute,
	redirectToRoute,
	relativeRedirectRoute,
} from "./routes/redirects/index.js";
import {
	headersRoute,
	ipRoute,
	userAgentRoute,
} from "./routes/request-inspection/index.js";
import { responseFormatRoutes } from "./routes/response-formats/index.js";
import {
	cacheRoutes,
	etagRoutes,
	responseHeadersRoutes,
} from "./routes/response-inspection/index.js";
import { statusCodeRoute } from "./routes/status-codes/index.js";
import { fastifySwaggerConfig, registerOpenApiJson } from "./swagger.js";
import { TapManager } from "./tap-manager.js";

export function resolvePackageRoot(metaUrl?: string): string {
	if (!metaUrl) {
		return process.cwd();
	}

	return path.resolve(path.dirname(fileURLToPath(metaUrl)), "..");
}

const packageRoot = resolvePackageRoot(import.meta.url);
const defaultSiteDistPath = path.join(packageRoot, "site", "dist");
const defaultPublicPath = path.join(packageRoot, "public");

const requestOrigin = (request: FastifyRequest): string => {
	const host = request.headers.host || "mockhttp.org";
	const forwarded = request.headers["x-forwarded-proto"];
	const forwardedProto = Array.isArray(forwarded) ? forwarded[0] : forwarded;
	const protocol = (forwardedProto ?? request.protocol).includes("https")
		? "https"
		: "http";
	return `${protocol}://${host}`;
};

export type HttpBinOptions = {
	httpMethods?: boolean;
	redirects?: boolean;
	requestInspection?: boolean;
	responseInspection?: boolean;
	statusCodes?: boolean;
	responseFormats?: boolean;
	cookies?: boolean;
	anything?: boolean;
	auth?: boolean;
	images?: boolean;
	dynamicData?: boolean;
	bins?: boolean;
};

export type HttpsOptions = {
	/**
	 * PEM-encoded certificate string, or file path to a certificate PEM file.
	 */
	cert?: string;
	/**
	 * PEM-encoded private key string, or file path to a private key PEM file.
	 */
	key?: string;
	/**
	 * If true, auto-generate a self-signed certificate. Defaults to true when no cert/key provided.
	 */
	autoGenerate?: boolean;
	/**
	 * Options for auto-generating a self-signed certificate. Only used when auto-generating.
	 */
	certificateOptions?: CertificateOptions;
};

export type MockHttpOptions = {
	/**
	 * The port to listen on. If not provided, defaults to 3000 and detects the next available port if in use.
	 */
	port?: number;
	/**
	 * The host to listen on. If not provided, defaults to '0.0.0.0'.
	 */
	host?: string;
	/**
	 * Whether to automatically detect the next available port if the provided port is in use. Defaults
	 * to true.
	 */
	autoDetectPort?: boolean;
	/**
	 * Whether to use Helmet for security headers. Defaults to true.
	 */
	helmet?: boolean;
	/**
	 * Whether to serve files from the package `public/` directory (favicon, logos).
	 * Defaults to true. Disable this when those files are served by another layer
	 * such as Cloudflare Workers Assets.
	 */
	staticFiles?: boolean;
	/**
	 * Whether to serve the Docula documentation site and OpenAPI spec. Defaults to true.
	 */
	apiDocs?: boolean;
	/**
	 * Path to the built Docula site (`site/dist`). Defaults to the package's
	 * `site/dist` directory. Explicit paths are resolved from the current working directory.
	 * The `siteDotfiles` option controls dotfiles in this directory.
	 */
	siteDistPath?: string;
	/**
	 * How the server answers a request for a dotfile in `siteDistPath`.
	 * A dotfile is a path that has a segment which starts with a dot.
	 * `ignore` gives a 404 response. `deny` gives a 403 response.
	 * `allow` serves the file. Defaults to `ignore`.
	 */
	siteDotfiles?: SiteDotfiles;
	/**
	 * Configure which httpbin-style mock routes to enable. Defaults to all enabled.
	 */
	httpBin?: HttpBinOptions;
	/**
	 * Rate limiting options. Defaults to 1000 requests per minute (localhost excluded).
	 * Set to undefined to disable rate limiting, or provide custom options to configure.
	 */
	rateLimit?: boolean | RateLimitPluginOptions;
	/**
	 * Hookified options.
	 */
	hookOptions?: HookifiedOptions;
	/**
	 * Whether to enable logging. Defaults to true.
	 */
	logging?: boolean;
	/**
	 * Fastify plugin boot timeout in milliseconds. Set to `0` to disable the
	 * timeout (needed on Cloudflare Workers, where avvio timers are unreliable).
	 */
	pluginTimeout?: number;
	/**
	 * HTTPS configuration. Set to true to auto-generate a self-signed certificate,
	 * or provide an object with cert/key strings/paths or auto-generation options.
	 */
	https?: boolean | HttpsOptions;
	/**
	 * Whether to enable HTTP/2 support. When used with `https`, enables h2 (HTTP/2 over TLS).
	 * When used without `https`, enables h2c (HTTP/2 cleartext).
	 * Defaults to false.
	 */
	http2?: boolean;
	/**
	 * Whether to allow HTTP/1.1 fallback when using HTTP/2 with HTTPS (ALPN negotiation).
	 * Only applies when both `http2` and `https` are enabled.
	 * Defaults to true.
	 */
	http1?: boolean;
};

/**
 * How the server answers a request for a dotfile in the docs site directory.
 */
export type SiteDotfiles = "allow" | "deny" | "ignore";

export class MockHttp extends Hookified {
	private _port = 3000;
	private _host = "0.0.0.0";
	private _autoDetectPort = true;
	private _helmet = true;
	private _staticFiles = true;
	private _apiDocs = true;
	private _siteDistPath = defaultSiteDistPath;
	private _siteDotfiles: SiteDotfiles = "ignore";
	private _logging = true;
	private _pluginTimeout?: number;
	private _httpBin: HttpBinOptions = {
		httpMethods: true,
		redirects: true,
		requestInspection: true,
		responseInspection: true,
		responseFormats: true,
		statusCodes: true,
		cookies: true,
		anything: true,
		auth: true,
		images: true,
		dynamicData: true,
		bins: true,
	};

	private _rateLimit?: RateLimitPluginOptions = {
		max: 1000,
		timeWindow: "1 minute",
		allowList: ["127.0.0.1", "::1"],
	};

	private _http2 = false;
	private _http1 = true;
	private _https: HttpsOptions | undefined;
	private _httpsCredentials: { cert: string; key: string } | undefined;

	private _server: FastifyInstance | undefined;
	private _taps: TapManager = new TapManager();
	private _bins: MockHttpBins = new MockHttpBins();
	private _binHealthCheck?: () => Promise<BinHealth>;

	constructor(options?: MockHttpOptions) {
		super(options?.hookOptions);

		if (options?.port) {
			this._port = options.port;
		}

		if (options?.host) {
			this._host = options.host;
		}

		if (options?.autoDetectPort !== undefined) {
			this._autoDetectPort = options.autoDetectPort;
		}

		if (options?.helmet !== undefined) {
			this._helmet = options.helmet;
		}

		if (options?.staticFiles !== undefined) {
			this._staticFiles = options.staticFiles;
		}

		if (options?.apiDocs !== undefined) {
			this._apiDocs = options.apiDocs;
		}

		if (options?.siteDistPath !== undefined) {
			this._siteDistPath = path.resolve(options.siteDistPath);
		}

		if (options?.siteDotfiles !== undefined) {
			this._siteDotfiles = options.siteDotfiles;
		}

		if (options?.httpBin !== undefined) {
			this._httpBin = options.httpBin;
		}

		if (options?.rateLimit !== undefined) {
			if (options.rateLimit === false) {
				this._rateLimit = undefined;
			} else {
				this._rateLimit = options.rateLimit as RateLimitPluginOptions;
			}
		}

		if (options?.logging !== undefined) {
			this._logging = options.logging;
		}

		if (options?.pluginTimeout !== undefined) {
			this._pluginTimeout = options.pluginTimeout;
		}

		if (options?.http2 !== undefined) {
			this._http2 = options.http2;
		}

		if (options?.http1 !== undefined) {
			this._http1 = options.http1;
		}

		if (options?.https !== undefined) {
			if (options.https === true) {
				this._https = { autoGenerate: true };
			} else if (options.https === false) {
				this._https = undefined;
			} else {
				this._https = options.https;
			}
		}
	}

	/**
	 * The port to listen on. If not provided, defaults to 3000 and detects the next available port if in use.
	 * @default 3000
	 */
	public get port(): number {
		return this._port;
	}

	/**
	 * The port to listen on. If not provided, defaults to 3000 and detects the next available port if in use.
	 * @default 3000
	 */
	public set port(port: number) {
		this._port = port;
	}

	/**
	 * The host to listen on. If not provided, defaults to 'localhost'.
	 * @default 'localhost'
	 */
	public get host(): string {
		return this._host;
	}

	/**
	 * The host to listen on. If not provided, defaults to 'localhost'.
	 * @default 'localhost'
	 */
	public set host(host: string) {
		this._host = host;
	}

	/**
	 * Whether to automatically detect the next available port if the provided port is in use. Defaults to true.
	 * @default true
	 */
	public get autoDetectPort(): boolean {
		return this._autoDetectPort;
	}

	/**
	 * Whether to automatically detect the next available port if the provided port is in use. Defaults to true.
	 * @default true
	 */
	public set autoDetectPort(autoDetectPort: boolean) {
		this._autoDetectPort = autoDetectPort;
	}

	/**
	 * Whether to use Helmet for security headers. Defaults to true.
	 * @default true
	 */
	public get helmet(): boolean {
		return this._helmet;
	}

	/**
	 * Whether to use Helmet for security headers. Defaults to true.
	 * @default true
	 */
	public set helmet(helmet: boolean) {
		this._helmet = helmet;
	}

	/**
	 * Whether to serve files from the package `public/` directory. Defaults to true.
	 * @default true
	 */
	public get staticFiles(): boolean {
		return this._staticFiles;
	}

	/**
	 * Whether to serve files from the package `public/` directory. Defaults to true.
	 * @default true
	 */
	public set staticFiles(staticFiles: boolean) {
		this._staticFiles = staticFiles;
	}

	/**
	 * Whether to serve the Docula documentation site and OpenAPI spec. Defaults to true.
	 * @default true
	 */
	public get apiDocs(): boolean {
		return this._apiDocs;
	}

	/**
	 * Whether to serve the Docula documentation site and OpenAPI spec. Defaults to true.
	 * @default true
	 */
	public set apiDocs(apiDocs: boolean) {
		this._apiDocs = apiDocs;
	}

	/**
	 * Path to the built Docula site served when `apiDocs` is enabled.
	 * @default the package `site/dist` directory
	 */
	public get siteDistPath(): string {
		return this._siteDistPath;
	}

	/**
	 * Path to the built Docula site served when `apiDocs` is enabled.
	 * @default the package `site/dist` directory
	 */
	public set siteDistPath(siteDistPath: string) {
		this._siteDistPath = path.resolve(siteDistPath);
	}

	/**
	 * How the server answers a request for a dotfile in `siteDistPath`.
	 * @default "ignore"
	 */
	public get siteDotfiles(): SiteDotfiles {
		return this._siteDotfiles;
	}

	/**
	 * How the server answers a request for a dotfile in `siteDistPath`.
	 * @default "ignore"
	 */
	public set siteDotfiles(siteDotfiles: SiteDotfiles) {
		this._siteDotfiles = siteDotfiles;
	}

	/**
	 * Whether to enable logging. Defaults to true.
	 * @default true
	 */
	public get logging(): boolean {
		return this._logging;
	}

	/**
	 * Whether to enable logging. Defaults to true.
	 * @default true
	 */
	public set logging(logging: boolean) {
		this._logging = logging;
	}

	/**
	 * Fastify plugin boot timeout in milliseconds. `undefined` uses Fastify's default.
	 */
	public get pluginTimeout(): number | undefined {
		return this._pluginTimeout;
	}

	/**
	 * Fastify plugin boot timeout in milliseconds. `undefined` uses Fastify's default.
	 */
	public set pluginTimeout(pluginTimeout: number | undefined) {
		this._pluginTimeout = pluginTimeout;
	}

	/**
	 * HTTPS configuration. Set to true to auto-generate a self-signed certificate,
	 * or provide an HttpsOptions object with cert/key or auto-generation options.
	 */
	public get https(): HttpsOptions | undefined {
		return this._https;
	}

	/**
	 * HTTPS configuration. Set to true to auto-generate a self-signed certificate,
	 * or provide an HttpsOptions object with cert/key or auto-generation options.
	 */
	public set https(value: boolean | HttpsOptions | undefined) {
		if (value === true) {
			this._https = { autoGenerate: true };
		} else if (value === false || value === undefined) {
			this._https = undefined;
		} else {
			this._https = value;
		}
	}

	/**
	 * Whether the server is running in HTTPS mode.
	 */
	public get isHttps(): boolean {
		return this._httpsCredentials !== undefined;
	}

	/**
	 * Whether HTTP/2 support is enabled.
	 * @default false
	 */
	public get http2(): boolean {
		return this._http2;
	}

	/**
	 * Whether HTTP/2 support is enabled.
	 * @default false
	 */
	public set http2(http2: boolean) {
		this._http2 = http2;
	}

	/**
	 * Whether to allow HTTP/1.1 fallback when using HTTP/2 with HTTPS.
	 * @default true
	 */
	public get http1(): boolean {
		return this._http1;
	}

	/**
	 * Whether to allow HTTP/1.1 fallback when using HTTP/2 with HTTPS.
	 * @default true
	 */
	public set http1(http1: boolean) {
		this._http1 = http1;
	}

	/**
	 * HTTP Bin options. Defaults to all enabled.
	 */
	public get httpBin(): HttpBinOptions {
		return this._httpBin;
	}

	/**
	 * HTTP Bin options. Defaults to all enabled.
	 */
	public set httpBin(httpBinary: HttpBinOptions) {
		this._httpBin = httpBinary;
	}

	/**
	 * Rate limiting options. Defaults to 1000 requests per minute (localhost excluded).
	 * Set to undefined to disable rate limiting, or provide custom options to configure.
	 * @default { max: 1000, timeWindow: "1 minute", allowList: ["127.0.0.1", "::1"] }
	 */
	public get rateLimit(): RateLimitPluginOptions | undefined {
		return this._rateLimit;
	}

	/**
	 * Rate limiting options. Defaults to 1000 requests per minute (localhost excluded).
	 * Set to undefined to disable rate limiting, or provide custom options to configure.
	 *
	 * Note: Changing this property requires restarting the server (close() then start()) for changes to take effect.
	 * @default { max: 1000, timeWindow: "1 minute", allowList: ["127.0.0.1", "::1"] }
	 */
	public set rateLimit(rateLimit: RateLimitPluginOptions | undefined) {
		this._rateLimit = rateLimit;
	}

	/**
	 * The Fastify server instance.
	 */
	public get server(): FastifyInstance {
		this._server ??= Fastify();
		return this._server;
	}

	/**
	 * The Fastify server instance.
	 */
	public set server(server: FastifyInstance) {
		this._server = server;
	}

	/**
	 * The TapManager instance for managing injection taps.
	 */
	public get taps(): TapManager {
		return this._taps;
	}

	/**
	 * The TapManager instance for managing injection taps.
	 */
	public set taps(taps: TapManager) {
		this._taps = taps;
	}

	/**
	 * The MockHttpBins instance for request bins.
	 */
	public get bins(): MockHttpBins {
		return this._bins;
	}

	/**
	 * The MockHttpBins instance for request bins.
	 */
	public set bins(bins: MockHttpBins) {
		this._bins = bins;
	}

	/**
	 * Override the bin storage probe used by `GET /healthz`.
	 * The default probe reads the in-memory Keyv.
	 */
	public set binHealthCheck(check: () => Promise<BinHealth>) {
		this._binHealthCheck = check;
	}

	/** Whether bin storage can serve a read or a MongoDB ping. */
	public checkBinStore(): Promise<BinHealth> {
		if (this._binHealthCheck) {
			return this._binHealthCheck();
		}
		return checkMemoryBinStore(this._bins.keyv);
	}

	/**
	 * Register plugins and routes without listening. Use `inject()` against
	 * `server`, or call `start()` to bind a port.
	 */
	public async initialize(): Promise<void> {
		// Resolve the HTTPS credentials and create the Fastify instance before
		// the try block. A TLS configuration error then rejects this method.
		this._httpsCredentials = undefined;
		const httpsCredentials = this._https
			? await this.resolveHttpsCredentials(this._https)
			: undefined;

		// Create Fastify instance with appropriate protocol options
		const fastifyOptions: Record<string, unknown> = {
			...getFastifyConfig(this._logging),
		};

		if (this._pluginTimeout !== undefined) {
			fastifyOptions.pluginTimeout = this._pluginTimeout;
		}

		if (this._http2) {
			fastifyOptions.http2 = true;
		}

		if (httpsCredentials) {
			const httpsOptions: Record<string, unknown> = {
				key: httpsCredentials.key,
				cert: httpsCredentials.cert,
			};
			if (this._http2) {
				httpsOptions.allowHTTP1 = this._http1;
			}

			fastifyOptions.https = httpsOptions;
		}

		const server = Fastify(fastifyOptions) as unknown as FastifyInstance;
		this._httpsCredentials = httpsCredentials;

		try {
			/* v8 ignore next -- @preserve */
			if (this._server?.server.listening) {
				await this._server.close();
			}

			this._server = server;

			// Register injection hook to intercept requests
			this._server.addHook("onRequest", async (request, reply) => {
				const matchedTap = this._taps.matchRequest(request);
				if (matchedTap) {
					// Handle both static response objects and response functions
					const injectionResponse =
						typeof matchedTap.response === "function"
							? matchedTap.response(request)
							: matchedTap.response;

					const { response, statusCode = 200, headers } = injectionResponse;

					// Set status code
					reply.code(statusCode);

					// Set headers if provided
					if (headers) {
						for (const [key, value] of Object.entries(headers)) {
							reply.header(key, value);
						}
					}

					// Send the response and prevent further processing
					return reply.send(response);
				}
			});

			if (this._staticFiles) {
				await this.server.register(fastifyStatic, {
					root: defaultPublicPath,
					wildcard: false,
					index: false,
				});
			}

			// Register the Helmet plugin for security headers
			if (this._helmet) {
				await this._server.register(fastifyHelmet, {
					contentSecurityPolicy: {
						directives: {
							defaultSrc: ["'self'"],
							scriptSrc: ["'self'", "'unsafe-inline'"],
							styleSrc: ["'self'", "'unsafe-inline'"],
							imgSrc: ["'self'", "data:", "https:"],
							fontSrc: ["'self'", "data:"],
							connectSrc: ["'self'", "https:"],
							frameSrc: ["'self'"],
							objectSrc: ["'none'"],
							upgradeInsecureRequests: [],
						},
					},
				});
			}

			// Register the rate limit plugin if configured
			if (this._rateLimit) {
				await this._server.register(fastifyRateLimit, this._rateLimit);
			}

			if (this._apiDocs) {
				await this.registerSwagger();
			}

			await this.server.register(healthRoute(() => this.checkBinStore()));

			const {
				httpMethods,
				redirects,
				requestInspection,
				responseInspection,
				responseFormats,
				statusCodes,
				cookies,
				anything,
				auth,
				images,
				dynamicData,
				bins,
			} = this._httpBin;

			if (httpMethods) {
				await this.registerHttpMethods();
			}

			if (statusCodes) {
				await this.registerStatusCodeRoutes();
			}

			if (requestInspection) {
				await this.registerRequestInspectionRoutes();
			}

			if (responseInspection) {
				await this.registerResponseInspectionRoutes();
			}

			if (responseFormats) {
				await this.registerResponseFormatRoutes();
			}

			if (redirects) {
				await this.registerRedirectRoutes();
			}

			if (cookies) {
				await this.registerCookieRoutes();
			}

			if (anything) {
				await this.registerAnythingRoutes();
			}

			if (auth) {
				await this.registerAuthRoutes();
			}

			if (images) {
				await this.registerImageRoutes();
			}

			if (dynamicData) {
				await this.registerDynamicDataRoutes();
			}

			if (bins) {
				await this.registerBinRoutes();
			}

			if (this._apiDocs) {
				await this.registerSite();
			}
		} catch (error) {
			/* v8 ignore next -- @preserve */
			this.server.log.error(error);
		}
	}

	/**
	 * Start the Fastify server. If the server is already running, it will be closed and restarted.
	 */
	public async start(): Promise<void> {
		await this.initialize();

		try {
			if (this._autoDetectPort) {
				const originalPort = this._port;
				this._port = await this.detectPort();

				if (originalPort !== this._port) {
					this.server.log.info(
						`Port ${originalPort} is in use, detected next available port: ${this._port}`,
					);
				}
			}

			await this.server.listen({ port: this._port, host: this._host });
		} catch (error) {
			/* v8 ignore next -- @preserve */
			this.server.log.error(error);
		}
	}

	/**
	 * Close the Fastify server.
	 */
	public async close(): Promise<void> {
		if (this._server) {
			await this._server.close();
		}
	}

	/**
	 * Detect the next available port to run on.
	 * @returns The port that is available to run on
	 */
	public async detectPort(): Promise<number> {
		const { port } = this;
		return detect(port);
	}

	/**
	 * Register OpenAPI generation and the Docula documentation site.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerApiDocs(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		await this.registerSwagger(fastifyInstance);
		await this.registerSite(fastifyInstance);
	}

	/**
	 * Register `@fastify/swagger` and the live `/openapi.json` spec route.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerSwagger(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(fastifySwagger, fastifySwaggerConfig);
		await registerOpenApiJson(fastify);
	}

	/**
	 * Serve the built Docula site from `siteDistPath` when the directory exists.
	 * The `siteDotfiles` option controls dotfiles in that directory.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerSite(fastifyInstance?: FastifyInstance): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		if (!existsSync(this._siteDistPath)) {
			fastify.log.warn(
				`Docula site not found at ${this._siteDistPath}; skipping static docs`,
			);
			return;
		}

		const sitemapPath = path.join(this._siteDistPath, "sitemap.xml");
		if (existsSync(sitemapPath)) {
			fastify.get(
				"/sitemap.xml",
				{ schema: { hide: true } },
				async (request, reply) => {
					const xml = await fsPromises.readFile(sitemapPath, "utf8");
					return reply
						.type("application/xml")
						.send(
							xml.replaceAll("https://mockhttp.org", requestOrigin(request)),
						);
				},
			);
		}

		await fastify.register(fastifyStatic, {
			root: this._siteDistPath,
			prefix: "/",
			decorateReply: !fastify.hasReplyDecorator("sendFile"),
			index: ["index.html"],
			wildcard: true,
			// Always set this option. Then a new plugin default cannot change it.
			dotfiles: this._siteDotfiles,
		});
	}

	/**
	 * Register the HTTP methods routes.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerHttpMethods(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(getRoute);
		await fastify.register(postRoute);
		await fastify.register(deleteRoute);
		await fastify.register(putRoute);
		await fastify.register(patchRoute);
	}

	/**
	 * Register the status code routes.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerStatusCodeRoutes(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(statusCodeRoute);
	}

	/**
	 * Register the request inspection routes.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerRequestInspectionRoutes(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(ipRoute);
		await fastify.register(headersRoute);
		await fastify.register(userAgentRoute);
	}

	/**
	 * Register the response inspection routes.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerResponseInspectionRoutes(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(cacheRoutes);
		await fastify.register(etagRoutes);
		await fastify.register(responseHeadersRoutes);
	}

	public async registerResponseFormatRoutes(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(responseFormatRoutes);
	}

	/**
	 * Register the redirect routes.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerRedirectRoutes(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(absoluteRedirectRoute);
		await fastify.register(relativeRedirectRoute);
		await fastify.register(redirectToRoute);
	}

	/**
	 * Register the cookie routes.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerCookieRoutes(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(fastifyCookie);
		await fastify.register(getCookiesRoute);
		await fastify.register(postCookieRoute);
		await fastify.register(deleteCookieRoute);
	}

	/**
	 * Register the anything routes.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerAnythingRoutes(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(anythingRoute);
	}

	/**
	 * Register the auth routes.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerAuthRoutes(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(basicAuthRoute);
		await fastify.register(hiddenBasicAuthRoute);
		await fastify.register(bearerAuthRoute);
		await fastify.register(digestAuthRoute);
	}

	/**
	 * Register the image routes.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerImageRoutes(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(imageRoutes);
	}

	/**
	 * Register the dynamic data routes.
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerDynamicDataRoutes(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(uuidRoute);
		await fastify.register(bytesRoute);
		await fastify.register(streamBytesRoute);
		await fastify.register(delayRoute);
		await fastify.register(base64Route);
		await fastify.register(streamRoute);
		await fastify.register(rangeRoute);
		await fastify.register(dripRoute);
		await fastify.register(linksRoute);
	}

	/**
	 * Register the request bin routes (management at /bins and capture at /b/:id).
	 * @param fastifyInstance - the server instance to register the routes on.
	 */
	public async registerBinRoutes(
		fastifyInstance?: FastifyInstance,
	): Promise<void> {
		const fastify = fastifyInstance ?? this.server;
		await fastify.register(binsManagementRoute(this._bins));
		await fastify.register(binsCaptureRoute(this._bins));
	}
	private async resolveHttpsCredentials(
		options: HttpsOptions,
	): Promise<{ cert: string; key: string }> {
		if (options.cert && options.key) {
			const cert = await this.loadPemValue(options.cert);
			const key = await this.loadPemValue(options.key);
			return { cert, key };
		}

		if ((options.cert || options.key) && options.autoGenerate !== true) {
			throw new Error(
				"HTTPS options must include both 'cert' and 'key'. Only one was provided.",
			);
		}

		if (options.autoGenerate !== false) {
			const result = generateCertificate(options.certificateOptions);
			return { cert: result.cert, key: result.key };
		}

		throw new Error(
			"HTTPS is enabled but no certificate was provided and autoGenerate is false.",
		);
	}

	private async loadPemValue(value: string): Promise<string> {
		if (value.startsWith("-----")) {
			return value;
		}

		return fsPromises.readFile(value, "utf8");
	}
}

export const mockhttp = MockHttp;
