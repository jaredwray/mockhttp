import process from "node:process";
import { afterEach, describe, expect, it } from "vitest";
import { start } from "../src/index.js";

describe("start", () => {
	afterEach(() => {
		delete process.env.PORT;
		delete process.env.HOST;
		delete process.env.AUTO_DETECT_PORT;
		delete process.env.MOCKHTTP_HELMET;
	});

	it("should start the server and log info", async () => {
		process.env.PORT = "8080";
		process.env.HOST = "localhost";
		process.env.MOCKHTTP_HELMET = "false";
		const mockHttp = await start();
		expect(mockHttp.port).toBe(8080);
		expect(mockHttp.host).toBe("localhost");
		expect(mockHttp.autoDetectPort).toBe(true);
		expect(mockHttp.helmet).toBe(false);
		await mockHttp.close();
	});

	it("should keep the requested port when auto detect is disabled", async () => {
		process.env.PORT = "8081";
		process.env.HOST = "localhost";
		process.env.AUTO_DETECT_PORT = "false";
		const mockHttp = await start();
		expect(mockHttp.autoDetectPort).toBe(false);
		expect(mockHttp.port).toBe(8081);
		await mockHttp.close();
	});

	it("rejects a port that is not an integer", async () => {
		process.env.PORT = "nope";
		await expect(start()).rejects.toThrow("PORT must be an integer.");
	});
});
