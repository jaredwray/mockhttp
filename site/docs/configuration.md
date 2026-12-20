---
title: Configuration
order: 6
---

# Environment variables

The exported `start()` function reads these variables.

```javascript
import { start } from '@jaredwray/mockhttp';

const mock = await start();
```

`new MockHttp()` and `mock.start()` do not read them. Docker, Wasmer, and `node dist/index.mjs` call the exported `start()` function.

`PORT`, `HOST`, `LOGGING`, `HTTP2`, and `AUTO_DETECT_PORT` have no prefix. Each other variable starts with `MOCKHTTP_`.

Set `true` or `false` for a boolean variable. The server ignores the letter case. A blank variable has no effect.

A value that is not valid in `PORT` or in a `MOCKHTTP_` variable stops the start. For `LOGGING`, `HTTP2`, and `AUTO_DETECT_PORT`, text that is not `true` or `false` has no effect. The server then writes one warning to stderr.

Hooks, `keyGenerator`, and `errorResponseBuilder` stay in code.

## Listen

| Variable | Default | Effect |
| --- | --- | --- |
| `PORT` | `3000` | Port from 0 to 65535. The server reads the integer at the start of the value. |
| `HOST` | `0.0.0.0` | Address that the server binds. |
| `AUTO_DETECT_PORT` | `true` | When `true`, the server selects the next free port. |

## Server flags

| Variable | Default | Effect |
| --- | --- | --- |
| `LOGGING` | `true` | When `false`, the server writes no log. |
| `MOCKHTTP_HELMET` | `true` | When `false`, the server does not add Helmet headers. |
| `MOCKHTTP_STATIC_FILES` | `true` | When `false`, the server does not serve files from `public/`. |
| `MOCKHTTP_API_DOCS` | `true` | When `false`, the server does not serve the docs site. |
| `MOCKHTTP_SITE_DIST_PATH` | package `site/dist` | Path of the built docs site. |
| `MOCKHTTP_SITE_DOTFILES` | `ignore` | `allow` serves dotfiles from the docs site path. `deny` gives a 403 response. `ignore` gives a 404 response. |
| `MOCKHTTP_PLUGIN_TIMEOUT` | Fastify default | Boot time limit in milliseconds. Set `0` to remove the limit. |

## Protocol

| Variable | Default | Effect |
| --- | --- | --- |
| `HTTP2` | `false` | When `true`, the server turns HTTP/2 on. |
| `MOCKHTTP_HTTP1` | `true` | When `false`, HTTP/2 with HTTPS rejects HTTP/1.1. |
| `MOCKHTTP_HTTPS` | off | When `true`, the server generates a certificate. When `false`, HTTPS stays off. |
| `MOCKHTTP_HTTPS_CERT` | none | Certificate text or a file path. Set it with `MOCKHTTP_HTTPS_KEY`. |
| `MOCKHTTP_HTTPS_KEY` | none | Private key text or a file path. Set it with `MOCKHTTP_HTTPS_CERT`. |
| `MOCKHTTP_HTTPS_AUTO_GENERATE` | on with HTTPS | When `false`, set `MOCKHTTP_HTTPS_CERT` and `MOCKHTTP_HTTPS_KEY`. |
| `MOCKHTTP_HTTPS_COMMON_NAME` | `localhost` | Common name on a generated certificate. It does not change the subject alternative names. |
| `MOCKHTTP_HTTPS_VALIDITY_DAYS` | `365` | Valid days for a generated certificate. Use 1 to 36500. |
| `MOCKHTTP_HTTPS_KEY_SIZE` | `2048` | RSA key size in bits. Use 2048 to 8192. |
| `MOCKHTTP_HTTPS_ALT_NAMES` | `dns:localhost,ip:127.0.0.1,ip:::1` | Subject alternative names on a generated certificate. The list replaces the default list. |

A certificate variable such as `MOCKHTTP_HTTPS_COMMON_NAME` turns HTTPS on.

When `MOCKHTTP_HTTPS` is `false`, HTTPS stays off. The server then ignores the other `MOCKHTTP_HTTPS_` variables.

Use certificate files or the name variables. Use only one of those two groups.

`MOCKHTTP_HTTPS_COMMON_NAME` sets only the common name. The subject alternative names stay at the defaults: `dns:localhost`, `ip:127.0.0.1`, and `ip:::1`. A TLS client ignores the common name when the certificate has a subject alternative name. To serve a different host name, set `MOCKHTTP_HTTPS_ALT_NAMES`.

`MOCKHTTP_HTTPS_ALT_NAMES` replaces the default names. Start each name with `dns:` or `ip:`. Put a comma between names. A `dns:` name has ASCII letters, digits, and hyphens, with one dot between labels. An `ip:` name is one IPv4 address or one IPv6 address.

```bash
MOCKHTTP_HTTPS_ALT_NAMES=dns:mock.example,ip:10.0.0.8 node dist/index.mjs
```

## Rate limit

| Variable | Default | Effect |
| --- | --- | --- |
| `MOCKHTTP_RATE_LIMIT` | on | Set `false` to turn the rate limit off. |
| `MOCKHTTP_RATE_LIMIT_MAX` | `1000` | Maximum requests in the window. Use 1 or more. |
| `MOCKHTTP_RATE_LIMIT_TIME_WINDOW` | `1 minute` | A positive integer of milliseconds, or one number and one unit such as `1 minute`. |
| `MOCKHTTP_RATE_LIMIT_ALLOW_LIST` | `127.0.0.1,::1` | IP addresses that skip the limit. Each item is one exact address. A CIDR range is not valid. The list replaces the default list. |
| `MOCKHTTP_RATE_LIMIT_CACHE` | plugin default | Size of the client cache. Use 1 or more. |
| `MOCKHTTP_RATE_LIMIT_BAN` | `-1` | Violations before a ban. `-1` turns the ban off. |
| `MOCKHTTP_RATE_LIMIT_SKIP_ON_ERROR` | `false` | When `true`, a store error skips the limit. |
| `MOCKHTTP_RATE_LIMIT_CONTINUE_EXCEEDING` | `false` | When `true`, a request renews the window. |
| `MOCKHTTP_RATE_LIMIT_ENABLE_DRAFT_SPEC` | `false` | When `true`, the server sends draft rate-limit headers. |

When `MOCKHTTP_RATE_LIMIT` is `false`, the rate limit is off. The server then ignores the other `MOCKHTTP_RATE_LIMIT_` variables.

Set one field and the other default fields stay.

```bash
MOCKHTTP_RATE_LIMIT=false LOGGING=false node dist/index.mjs
```

## Route groups

Each variable turns one route group on or off. The default is `true`.

| Variable | Route group |
| --- | --- |
| `MOCKHTTP_HTTP_BIN_HTTP_METHODS` | HTTP method routes |
| `MOCKHTTP_HTTP_BIN_REDIRECTS` | Redirect routes |
| `MOCKHTTP_HTTP_BIN_REQUEST_INSPECTION` | Request inspection routes |
| `MOCKHTTP_HTTP_BIN_RESPONSE_INSPECTION` | Response inspection routes |
| `MOCKHTTP_HTTP_BIN_STATUS_CODES` | Status code routes |
| `MOCKHTTP_HTTP_BIN_RESPONSE_FORMATS` | Response format routes |
| `MOCKHTTP_HTTP_BIN_COOKIES` | Cookie routes |
| `MOCKHTTP_HTTP_BIN_ANYTHING` | Anything routes |
| `MOCKHTTP_HTTP_BIN_AUTH` | Authentication routes |
| `MOCKHTTP_HTTP_BIN_IMAGES` | Image routes |
| `MOCKHTTP_HTTP_BIN_DYNAMIC_DATA` | Dynamic data routes |
| `MOCKHTTP_HTTP_BIN_BINS` | Request bin routes |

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

The exported `start()` function reads `MOCKHTTP_RATE_LIMIT`. Set it to `false` to turn the rate limit off. `mock.start()` does not read it. The Environment variables section lists each variable.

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

The exported `start()` function reads `LOGGING`. Set it to `false` to turn logs off. `mock.start()` does not read it.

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
