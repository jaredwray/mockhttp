---
title: Configuration
order: 6
---

# Environment variables

`start()` reads these variables. `new MockHttp()` does not read them. Docker, Wasmer, and `node dist/index.mjs` call `start()`.

Set `true` or `false` for a boolean variable. A blank variable has no effect. Any other text stops the start.

Hooks, `keyGenerator`, and `errorResponseBuilder` stay in code.

## Listen

| Variable | Default | Effect |
| --- | --- | --- |
| `PORT` | `3000` | Port from 0 to 65535. |
| `HOST` | `0.0.0.0` | Address that the server binds. |
| `AUTO_DETECT_PORT` | `true` | When `true`, the server selects the next free port. |

## Server flags

| Variable | Default | Effect |
| --- | --- | --- |
| `LOGGING` | `true` | When `false`, the server writes no log. |
| `HELMET` | `true` | When `false`, the server does not add Helmet headers. |
| `STATIC_FILES` | `true` | When `false`, the server does not serve files from `public/`. |
| `API_DOCS` | `true` | When `false`, the server does not serve the docs site. |
| `SITE_DIST_PATH` | package `site/dist` | Path of the built docs site. |
| `PLUGIN_TIMEOUT` | Fastify default | Boot time limit in milliseconds. Set `0` to remove the limit. |

## Protocol

| Variable | Default | Effect |
| --- | --- | --- |
| `HTTP2` | `false` | When `true`, the server turns HTTP/2 on. |
| `HTTP1` | `true` | When `false`, HTTP/2 with HTTPS rejects HTTP/1.1. |
| `HTTPS` | off | When `true`, the server generates a certificate. When `false`, HTTPS stays off. |
| `HTTPS_CERT` | none | Certificate text or a file path. Set it with `HTTPS_KEY`. |
| `HTTPS_KEY` | none | Private key text or a file path. Set it with `HTTPS_CERT`. |
| `HTTPS_AUTO_GENERATE` | on with HTTPS | When `false`, set `HTTPS_CERT` and `HTTPS_KEY`. |
| `HTTPS_COMMON_NAME` | `localhost` | Name on a generated certificate. |
| `HTTPS_VALIDITY_DAYS` | `365` | Valid days for a generated certificate. Use 1 or more. |
| `HTTPS_KEY_SIZE` | `2048` | RSA key size. Use 2048 or more. |
| `HTTPS_ALT_NAMES` | localhost names | Names for the certificate. Use `dns:` or `ip:` and a comma between names. |

A certificate variable such as `HTTPS_COMMON_NAME` turns HTTPS on.

Use certificate files or the name variables. Use only one of those two groups.

## Rate limit

| Variable | Default | Effect |
| --- | --- | --- |
| `RATE_LIMIT` | on | Set `false` to turn the rate limit off. |
| `RATE_LIMIT_MAX` | `1000` | Maximum requests in the window. Use 1 or more. |
| `RATE_LIMIT_TIME_WINDOW` | `1 minute` | Milliseconds, or text such as `1 minute`. |
| `RATE_LIMIT_ALLOW_LIST` | `127.0.0.1,::1` | IP list that skips the limit. The list replaces the default list. |
| `RATE_LIMIT_CACHE` | plugin default | Size of the client cache. Use 0 or more. |
| `RATE_LIMIT_BAN` | `-1` | Violations before a ban. `-1` turns the ban off. |
| `RATE_LIMIT_SKIP_ON_ERROR` | `false` | When `true`, a store error skips the limit. |
| `RATE_LIMIT_CONTINUE_EXCEEDING` | `false` | When `true`, a request renews the window. |
| `RATE_LIMIT_ENABLE_DRAFT_SPEC` | `false` | When `true`, the server sends draft rate-limit headers. |

When `RATE_LIMIT` is `false`, remove the other `RATE_LIMIT_` variables.

Set one field and the other default fields stay.

```bash
RATE_LIMIT=false LOGGING=false node dist/index.mjs
```

## Route groups

Each variable turns one route group on or off. The default is `true`.

| Variable | Route group |
| --- | --- |
| `HTTP_BIN_HTTP_METHODS` | HTTP method routes |
| `HTTP_BIN_REDIRECTS` | Redirect routes |
| `HTTP_BIN_REQUEST_INSPECTION` | Request inspection routes |
| `HTTP_BIN_RESPONSE_INSPECTION` | Response inspection routes |
| `HTTP_BIN_STATUS_CODES` | Status code routes |
| `HTTP_BIN_RESPONSE_FORMATS` | Response format routes |
| `HTTP_BIN_COOKIES` | Cookie routes |
| `HTTP_BIN_ANYTHING` | Anything routes |
| `HTTP_BIN_AUTH` | Authentication routes |
| `HTTP_BIN_IMAGES` | Image routes |
| `HTTP_BIN_DYNAMIC_DATA` | Dynamic data routes |
| `HTTP_BIN_BINS` | Request bin routes |

# Rate Limiting

MockHttp supports rate limiting using [@fastify/rate-limit](https://github.com/fastify/fastify-rate-limit). Rate limiting is **enabled by default** at **1000 requests per minute** with **localhost (127.0.0.1 and ::1) excluded** from rate limiting.

## Default Rate Limiting

By default, MockHttp applies the following rate limit:
- **1000 requests per minute** per IP address
- **Localhost is excluded** - requests from 127.0.0.1 and ::1 bypass rate limiting (ideal for local development and testing)

```javascript
import { MockHttp } from '@jaredwray/mockhttp';

const mock = new MockHttp();
await mock.start();
// Rate limiting is active (1000 req/min) except for localhost
```

## Customizing Rate Limiting

To customize rate limiting, pass a `rateLimit` configuration object when creating your MockHttp instance:

```javascript
import { MockHttp } from '@jaredwray/mockhttp';

const mock = new MockHttp({
  rateLimit: {
    max: 100,              // Maximum 100 requests
    timeWindow: '1 minute' // Per 1 minute window
  }
});

await mock.start();
```

## Common Configuration Options

The `rateLimit` option accepts all [@fastify/rate-limit options](https://github.com/fastify/fastify-rate-limit#options):

### Basic Rate Limiting

```javascript
// Limit to 50 requests per minute
const mock = new MockHttp({
  rateLimit: {
    max: 50,
    timeWindow: '1 minute'
  }
});
```

### Stricter Limits with Custom Error Response

```javascript
const mock = new MockHttp({
  rateLimit: {
    max: 30,
    timeWindow: 60000, // 1 minute in milliseconds
    errorResponseBuilder: (req, context) => ({
      statusCode: 429,
      error: 'Too Many Requests',
      message: `Rate limit exceeded. Try again in ${context.after}`
    })
  }
});
```

### Allow List (Exclude Specific IPs)

```javascript
const mock = new MockHttp({
  rateLimit: {
    max: 100,
    timeWindow: '1 minute',
    allowList: ['127.0.0.1', '192.168.1.100'] // These IPs bypass rate limiting
  }
});
```

### Custom Key Generator (Rate Limit by Header)

```javascript
const mock = new MockHttp({
  rateLimit: {
    max: 100,
    timeWindow: '1 minute',
    keyGenerator: (request) => {
      // Rate limit by API key instead of IP
      return request.headers['x-api-key'] || request.ip;
    }
  }
});
```

### Advanced Configuration

```javascript
const mock = new MockHttp({
  rateLimit: {
    global: true,                    // Apply to all routes
    max: 100,                        // Max requests
    timeWindow: '1 minute',          // Time window
    cache: 10000,                    // Cache size for tracking clients
    skipOnError: false,              // Don't skip on storage errors
    ban: 10,                         // Ban after 10 rate limit violations
    continueExceeding: false,        // Don't reset window on each request
    enableDraftSpec: true,           // Use IETF draft spec headers
    addHeaders: {                    // Customize rate limit headers
      'x-ratelimit-limit': true,
      'x-ratelimit-remaining': true,
      'x-ratelimit-reset': true
    }
  }
});
```

## Disabling Rate Limiting

To disable rate limiting completely, set the `rateLimit` option to `false`:

```javascript
const mock = new MockHttp({
  rateLimit: false // Completely disable rate limiting
});

await mock.start();
// No rate limiting is applied to any requests
```

Set `RATE_LIMIT` to `false` for `start()`. The Environment variables section lists each variable.

**Note:** To change rate limiting settings after the server has started, you must restart the server:

```javascript
const mock = new MockHttp();
await mock.start(); // Starts with default rate limiting

// To change or disable rate limiting:
await mock.close();
mock.rateLimit = undefined; // or set new options
await mock.start(); // Restarts with new settings
```

## Available Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `max` | number \| function | `1000` | Maximum requests per time window |
| `timeWindow` | number \| string | `60000` | Duration of rate limit window (milliseconds or string like '1 minute') |
| `cache` | number | `5000` | LRU cache size for tracking clients |
| `allowList` | array \| function | `[]` | IPs or function to exclude from rate limiting |
| `keyGenerator` | function | IP-based | Function to generate unique client identifier |
| `errorResponseBuilder` | function | Default 429 | Custom error response function |
| `skipOnError` | boolean | `false` | Skip rate limiting if storage errors occur |
| `ban` | number | `-1` | Ban client after N violations (disabled by default) |
| `continueExceeding` | boolean | `false` | Renew time window on each request while limited |
| `enableDraftSpec` | boolean | `false` | Use IETF draft specification headers |

For the complete list of options, see the [@fastify/rate-limit documentation](https://github.com/fastify/fastify-rate-limit#options).

# Logging

MockHttp uses [Pino](https://github.com/pinojs/pino) for logging via Fastify's built-in logger. Logging is **enabled by default** but can be disabled when needed.

## Disabling Logging

```javascript
import { MockHttp } from '@jaredwray/mockhttp';

const mock = new MockHttp({ logging: false });
await mock.start();
// Server runs silently without any log output
```

Set `LOGGING` to `false` to turn logs off when you call `start()`.

```bash
LOGGING=false node dist/index.mjs
```

The Environment variables section lists every variable.

# Flexible URL Matching

MockHttp ignores trailing path segments that come after the parsable portion of a URL. This is useful when a client appends extra data to a known endpoint — instead of returning 404, MockHttp serves the closest matching route.

For example, all of these are served by `/status/:code`:

```
GET /status/429
GET /status/429/
GET /status/429/foo
GET /status/429/foo/bar
```

The rewrite preserves the query string and only triggers when a more specific route exists; URLs whose first path segment doesn't correspond to a registered route still return 404.
