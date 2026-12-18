import type { FastifyInstance } from "fastify";
import pkg from "../package.json" with { type: "json" };

const description = `MockHTTP is an HTTP mock server and an httpbin replacement.

* [GitHub Repository](https://github.com/jaredwray/mockhttp)
* [Docker Image](https://hub.docker.com/r/jaredwray/mockhttp)
* [NPM Package](https://www.npmjs.com/package/@jaredwray/mockhttp)`;

export const fastifySwaggerConfig = {
	openapi: {
		info: {
			title: "Mock HTTP API",
			description,
			version: pkg.version,
		},
	},
};

export const withLocalServer = (spec: Record<string, unknown>) => {
	spec.servers = [{ url: "", description: "This instance" }];
	return spec;
};

export const registerOpenApiJson = async (fastify: FastifyInstance) => {
	fastify.get("/openapi.json", { schema: { hide: true } }, async () =>
		withLocalServer(fastify.swagger() as Record<string, unknown>),
	);
};
