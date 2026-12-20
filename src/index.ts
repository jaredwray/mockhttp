import process from "node:process";
import { applyEnvironmentOptions } from "./environment-options.js";
import { MockHttp } from "./mock-http.js";

// Start the Fastify server
export const start = async () => {
	const mockHttp = new MockHttp();
	applyEnvironmentOptions(mockHttp);

	await mockHttp.start();

	return mockHttp;
};

// Only start the server if this is the main module (not imported)
/* v8 ignore next -- @preserve */
if (import.meta.url === `file://${process.argv[1]}`) {
	await start();
}

export type { Bin, CapturedRequest } from "./bin-store.js";
export type {
	CertificateFileOptions,
	CertificateOptions,
	CertificateResult,
} from "./certificate.js";
export {
	generateCertificate,
	generateCertificateFiles,
} from "./certificate.js";
export type { HttpsOptions, SiteDotfiles } from "./mock-http.js";
export { MockHttp as default, MockHttp as mockhttp } from "./mock-http.js";
export type { MockHttpBinsOptions } from "./mock-http-bins.js";
export { MockHttpBins } from "./mock-http-bins.js";
export type {
	InjectionMatcher,
	InjectionResponse,
	InjectionTap,
} from "./tap-manager.js";
