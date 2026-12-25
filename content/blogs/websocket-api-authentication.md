# WebSocket API Authentication

WebSockets keep a connection open so a client and server can exchange messages in both directions. That persistent connection makes real-time features possible, but it also changes how teams need to think about identity and access control. A successful connection does not automatically mean every message is safe to accept, and authentication performed only once can become stale while the socket remains open.

This guide explains how WebSocket API authentication works, how to assess an implementation, and which safeguards are proportionate to the risk. It covers browser and server clients, common failure modes, and practical checks for developers building or reviewing an API.

## How WebSocket authentication works

A WebSocket connection usually begins with an HTTP request that asks the server to upgrade the connection. The server can accept the upgrade or reject it with an HTTP response. This opening handshake is an opportunity to authenticate the client before allocating a long-lived connection.

After the upgrade, communication happens through WebSocket frames rather than ordinary HTTP requests. The handshake's authentication context does not automatically authorize every action sent over the connection. The server still needs to decide whether the authenticated identity may perform each requested operation.

A useful way to model the lifecycle is:

1. **Establish identity:** Validate a session, credential, or other approved authentication mechanism during the handshake or in an initial authentication message.
2. **Authorize actions:** Check permissions for each message or operation, including access to specific records, channels, or subscriptions.
3. **Manage the session:** Handle expiry, revocation, disconnects, and reconnects while the connection is open.

Authentication answers who the client is. Authorization answers what that identity is allowed to do. Both are essential to WebSocket API security.

## Choose an authentication approach

The best approach depends on the clients you support, your existing identity system, and your threat model. Whatever you choose, avoid treating possession of a connection as proof of permission for every action.

### Authenticate during the HTTP handshake

Non-browser clients can often send an authorization header when opening a WebSocket connection, depending on the client library. The server validates the credential before upgrading. This keeps unauthenticated clients from reaching message handlers and makes rejection straightforward.

Browser JavaScript's native `WebSocket` constructor does not provide a general option for setting arbitrary headers. Browser applications commonly rely on an existing session cookie, or use a short-lived connection ticket obtained through an authenticated HTTPS request.

If you use cookies, set appropriate cookie attributes such as `Secure` and `HttpOnly`, and choose a `SameSite` policy that fits the application. Cookie protections are useful, but they do not replace validating the request's `Origin` on the server.

### Authenticate with an initial message

Some systems accept the WebSocket upgrade first and require an authentication message immediately afterward. This can work when clients cannot provide suitable handshake credentials, but it creates a period in which the server has an open, unauthenticated connection.

If you use this pattern:

- Set a short authentication deadline and close connections that miss it.
- Do not send private data, join privileged channels, or accept application actions before authentication succeeds.
- Limit unauthenticated connection counts, message size, and processing cost.
- Validate the credential and bind the resulting identity to the connection before enabling normal message handling.

This approach is not a reason to trust a client-supplied user ID or role. Derive identity and permissions from validated server-side credentials.

### Use short-lived connection tickets carefully

A browser can request a short-lived ticket over authenticated HTTPS and then present it when opening the WebSocket. A ticket should be narrowly scoped, expire quickly, and ideally be single-use. The server should validate it before accepting the connection.

Avoid putting long-lived bearer tokens in a URL query string. URLs can be captured in proxy, server, monitoring, or diagnostic logs. If a design requires a query-string ticket, reduce its value and exposure: use a one-time, short-lived credential, redact it from logs, and never treat the URL as a safe place for a reusable secret.

Do not put credentials in the WebSocket subprotocol field as a workaround. Subprotocol values are part of the handshake, not a secret storage mechanism.

## Example: validate a session before upgrading

The following Node.js example uses the `ws` package and an existing session lookup function. It illustrates the control flow; `getSessionFromRequest` must be implemented to validate the application's real session securely.

```js
import { WebSocketServer } from 'ws';

const wss = new WebSocketServer({ noServer: true });
const allowedOrigins = new Set([
  'https://app.example.com'
]);

server.on('upgrade', async (req, socket, head) => {
  const origin = req.headers.origin;

  // Origin checking helps prevent cross-site use of cookie-authenticated sockets.
  if (!origin || !allowedOrigins.has(origin)) {
    return rejectUpgrade(socket, '403 Forbidden');
  }

  try {
    const session = await getSessionFromRequest(req);

    if (!session) {
      return rejectUpgrade(socket, '401 Unauthorized');
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.userId = session.userId;
      wss.emit('connection', ws, req);
    });
  } catch {
    rejectUpgrade(socket, '401 Unauthorized');
  }
});

function rejectUpgrade(socket, status) {
  socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
}
```

The example checks the origin and validates the session before the upgrade. The origin allowlist should contain the exact trusted origins for the application; do not accept arbitrary origins or use a loose suffix comparison. Origin is a browser security signal, not a substitute for authenticating the user: non-browser clients can send their own `Origin` header.

Once connected, authorize each operation as well. For example, before subscribing a socket to a private account feed, verify that the authenticated user is permitted to access that account. Do not rely on a client-provided account ID alone.

## Common WebSocket authentication failure modes

### Accepting connections without checking identity

A server may upgrade every request and assume authentication will be handled elsewhere. If message handlers then expose data or allow actions before identity is established, the endpoint is effectively unauthenticated.

**Improve it:** Authenticate before upgrading where practical. If authentication happens in the first message, enforce a deadline and keep the connection in a restricted state until validation succeeds.

### Treating authentication as authorization

A valid user may still request another user's data, subscribe to an administrative channel, or invoke an operation outside their role. A connection-level check cannot answer every resource-level permission question.

**Improve it:** Authorize each sensitive message using the authenticated identity and the target resource. Apply the same access-control rules used by related HTTP endpoints.

### Relying on cookies without checking Origin

Browsers may attach cookies to WebSocket handshakes. In some application designs, a malicious site can attempt to open a socket to a trusted service using a victim's browser and session. This is commonly described as cross-site WebSocket hijacking.

**Improve it:** For browser clients, validate `Origin` against an explicit allowlist before accepting a cookie-authenticated connection. Use secure cookie settings as an additional safeguard. Do not treat Origin checks as a replacement for authentication, since non-browser clients can forge the header.

### Putting reusable credentials in URLs

Query-string credentials can escape into logs and operational tooling, even when the connection itself uses TLS. TLS protects data in transit between endpoints; it does not prevent secrets from being recorded by systems that handle the request.

**Improve it:** Prefer handshake headers for clients that support them, established secure sessions for browser clients, or narrowly scoped one-time tickets. Redact sensitive values from logs and avoid logging full connection URLs.

### Ignoring token expiry and revocation

A token may be valid when the connection opens but expire or be revoked before the socket closes. A WebSocket does not automatically revalidate a token just because time passes.

**Improve it:** Decide how long a connection may outlive its authentication context. Depending on the use case, close sockets at expiry, periodically revalidate sessions, or notify active connections when a session is revoked. On reconnect, require fresh validation.

### Trusting client claims

A client can change message fields such as `userId`, `role`, or `isAdmin`. These values are input, not proof of identity or authority.

**Improve it:** Bind the authenticated principal to server-side connection state. Validate message schemas and treat every client-supplied identifier as a resource request that needs authorization.

### Missing operational limits

Authentication does not prevent resource exhaustion by itself. An authenticated client can still open too many connections, send oversized messages, or make expensive requests.

**Improve it:** Set connection, message-size, and rate limits that fit the application. Apply limits per identity and, where appropriate, per IP or other network signal. Add idle timeouts and backpressure handling, and define what happens when clients exceed limits.

## A practical assessment checklist

Use these questions when reviewing a WebSocket endpoint or its surrounding infrastructure:

1. **Handshake:** Is every connection authenticated before privileged behavior is possible? Are invalid credentials rejected before the upgrade when the design allows it?
2. **Browser protections:** If cookies authenticate browser clients, does the server validate an explicit `Origin` allowlist? Are cookie attributes appropriate for the deployment?
3. **Credential handling:** Are long-lived tokens kept out of URLs and logs? Are any connection tickets short-lived, narrowly scoped, and protected against reuse?
4. **Authorization:** Does every message that reads or changes protected data check the user's permission for that specific action and resource?
5. **Session lifecycle:** What happens on token expiry, logout, account disablement, or permission changes? Are reconnects authenticated again?
6. **Input and resource controls:** Are message types and payloads validated? Are limits in place for connection counts, message size, rate, and idle duration?
7. **Transport and infrastructure:** Is `wss://` used outside local development? Do reverse proxies correctly support the HTTP upgrade and preserve the authentication context needed by the application?
8. **Observability:** Can the team investigate rejected handshakes and abnormal message patterns without recording credentials or unnecessary sensitive payloads?

A review should include both positive and negative tests: valid users should reach only permitted resources, while missing, expired, malformed, and unauthorized credentials should fail safely.

## Testing and troubleshooting

Test the WebSocket endpoint in a controlled environment with the same proxy and authentication path used in production. A command-line client such as `wscat` can help inspect handshake behavior; the exact flags vary by version. For example, a client that supports custom headers can be invoked in this general form:

```sh
wscat -c wss://api.example.com/realtime -H 'Authorization: Bearer YOUR_TEST_TOKEN'
```

Use a non-production test credential and avoid placing real secrets in shell history or shared terminal logs. Browser testing should use the actual application origin, because browser cookie behavior and the `Origin` header are part of the flow.

Useful cases to verify include:

- No credential, invalid credential, expired credential, and revoked session.
- A valid identity attempting to access another user's resource.
- A browser connection from an unapproved origin.
- A client that connects but never sends its required authentication message, if using first-message authentication.
- Token expiry while a connection is active, followed by a reconnect.
- Oversized, malformed, repeated, or out-of-rate messages.

If a handshake fails unexpectedly, inspect the HTTP status and server-side rejection reason without logging the credential. If the handshake succeeds but messages fail, check message-level authorization, schema validation, and any session state attached to the connection. When failures appear only behind a proxy, verify that it supports WebSocket upgrades and forwards the relevant headers; do not weaken authentication as a workaround.

## Frequently asked questions

### Does a WebSocket connection use HTTP authentication?

The connection begins with an HTTP upgrade request, so HTTP-level authentication mechanisms can be used during the handshake. After the upgrade, messages use the WebSocket protocol. The application still needs to enforce authorization for message actions and manage the authenticated session over time.

### Can a browser WebSocket send an Authorization header?

The native browser `WebSocket` API does not expose a general way to set arbitrary request headers. Common alternatives include a secure session cookie or a short-lived connection ticket obtained through an authenticated HTTPS request. Avoid using a reusable bearer token in the URL.

### Is checking Origin enough to authenticate a WebSocket client?

No. Origin checking helps defend browser-based applications against unwanted cross-site connections, especially when cookies are used. It does not establish a client's identity, and non-browser clients can send a chosen Origin value. Authenticate the client separately.

### Should every WebSocket message be authenticated?

The connection should have an authenticated identity before privileged actions are allowed. Each sensitive message should also be authorized for the requested action and resource. This does not necessarily mean validating a password or token from scratch for every frame; it means making a server-side permission decision for each operation.

## Conclusion

WebSocket API authentication is a lifecycle problem, not just a handshake check. Establish identity using a mechanism suited to the client, restrict what an unauthenticated connection can do, authorize sensitive messages, and decide how expiry and revocation affect open sockets. Combine those controls with Origin validation where relevant, careful credential handling, input validation, and practical resource limits.

Teams that assess the handshake, message handlers, session lifecycle, and deployment path together are better positioned to find gaps before they become access-control or availability incidents.
