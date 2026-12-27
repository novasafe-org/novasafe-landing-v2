# API Security for Mobile Backends

Mobile apps depend on backend APIs for accounts, data, payments, messaging, and other core features. That makes API security for mobile backends a design concern from the start—not a final layer to add after the app ships.

A mobile client runs on a device the user controls. App packages can be inspected, traffic can be observed on compromised devices, and requests can be replayed or modified. Obfuscation and platform protections can raise the effort required, but they do not make the client a trusted place to enforce access rules or store permanent secrets. The backend must verify every request and decide what that requester is allowed to do.

This guide explains the main risks and design choices, then offers practical defenses for developers building mobile APIs.

## What makes mobile API security different?

A mobile app is a client of your API, not a security boundary. Anything shipped to the device—including endpoint URLs, feature flags, and embedded keys—can potentially be discovered. A user can also call an API without using your official app, so backend security cannot depend on the app following its intended screens or workflows.

Mobile environments add several practical constraints:

- **Untrusted devices:** The operating system and app may be modified, instrumented, or running on a rooted or jailbroken device.
- **Intermittent connectivity:** Apps may retry requests, queue actions offline, or resume after long periods.
- **Long-lived sessions:** Users expect to stay signed in, which makes secure refresh-token handling important.
- **Different client versions:** Older app releases may continue calling the API after newer versions ship.
- **Sensitive local data:** Tokens and cached data may remain on a device after a session ends or an account is removed.

These constraints do not require a separate security model for every app. They do mean the API should treat each request as untrusted and enforce authorization server-side.

## The core security controls

### 1. Use secure transport

Serve APIs over HTTPS and configure TLS appropriately. Do not send credentials or sensitive data over cleartext HTTP. Use the operating system’s standard networking and certificate-validation behavior; do not disable certificate checks to work around development or connectivity problems.

Certificate pinning can reduce exposure to some forms of interception, but it adds operational complexity. Certificate rotation, backup pins, and recovery plans need careful testing. Pinning is not a replacement for TLS validation or backend authorization, and a determined attacker controlling a device may still be able to inspect app behavior.

### 2. Authenticate users with an appropriate flow

For native apps that sign users in through an OAuth 2.0 or OpenID Connect identity provider, use the authorization code flow with PKCE. Native apps are public clients: a client secret embedded in an app cannot be treated as confidential. PKCE helps protect the authorization code from being used by an unintended party during the redirect flow.

After sign-in, the app typically sends an access token to the API using the bearer-token authorization scheme:

```http
Authorization: Bearer <access-token>
```

The API should validate tokens according to the issuer’s configuration. For a signed JWT, that commonly includes checking the signature against trusted keys as well as the expected issuer, audience, expiry, and relevant claims. Do not accept a token merely because it can be decoded. If using opaque tokens, validate them through the intended introspection or session mechanism.

Keep access tokens short-lived enough to limit exposure, while balancing user experience and operational needs. Protect refresh tokens more carefully: store them using platform-provided secure storage, rotate them when the identity system supports rotation, and revoke sessions when appropriate. Never put tokens in URLs, analytics events, crash reports, or ordinary application logs.

An API key embedded in a mobile application is extractable. It may identify an app installation or support limited abuse controls, but it should not be the sole proof of a user’s identity or authorization.

### 3. Authorize every operation on the server

Authentication answers “who is making this request?” Authorization answers “may this identity perform this action on this resource?” Passing authentication does not automatically grant access to every record or endpoint.

A frequent API flaw is broken object-level authorization (BOLA): a user changes an identifier in a request and receives or modifies another user’s data. For example, an endpoint like `GET /v1/orders/{orderId}` must check that the authenticated user can access that specific order. It must not rely on an unpredictable identifier, a hidden button, or a client-side ownership check.

A simplified server-side pattern might look like this:

```javascript
async function getOrder(req, res) {
  const userId = req.auth.userId;
  const orderId = req.params.orderId;

  const order = await db.orders.findOne({
    id: orderId,
    ownerId: userId
  });

  if (!order) {
    return res.sendStatus(404);
  }

  return res.json({ id: order.id, status: order.status });
}
```

The exact implementation depends on your framework and data model. The important property is that the ownership or access condition is part of the server-side data access decision. Apply equivalent checks to updates, deletes, exports, and nested resources. For administrative or role-based operations, enforce the required role or permission on the backend as well.

### 4. Validate input and control output

Treat all client-supplied data as untrusted, including values from your own app. Validate request bodies, query parameters, path parameters, headers, and uploaded files against expected types, lengths, formats, and allowed values. Prefer allowlists and structured schemas over attempts to remove dangerous characters after the fact.

Use parameterized database queries and safe framework APIs to reduce injection risks. Enforce request-size limits, and avoid passing user input directly into shell commands, templates, or dynamic query expressions.

Responses matter too. Return only the fields the client needs. Avoid exposing internal identifiers, debug details, stack traces, or sensitive attributes simply because they exist in a database model. Use consistent error responses that help clients recover without revealing implementation details.

### 5. Limit abuse and protect expensive operations

Authentication does not stop a valid account, automated script, or stolen token from making excessive requests. Apply rate limits and resource controls based on the operation and risk. Consider limits by account, IP address, device signal, or a combination, while accounting for shared networks and carrier NAT.

Use stricter controls for sensitive actions such as password reset, one-time-code verification, account creation, payment operations, and expensive searches. Consider pagination limits, payload-size caps, concurrency controls, and quotas for costly backend work. Rate limits should produce a predictable response, such as HTTP `429 Too Many Requests`, and clients should handle retry guidance where provided.

Do not assume that a mobile app’s built-in delay, disabled button, or CAPTCHA is sufficient enforcement. Attackers can bypass client behavior and call the endpoint directly.

### 6. Handle retries and state changes carefully

Mobile networks drop connections, and clients may retry when they cannot tell whether a request succeeded. For operations that create charges, orders, or other consequential state, design retry behavior deliberately. An idempotency key can help the server recognize repeated attempts for the same logical operation, if the API defines how keys are scoped, stored, and expired.

For queued offline actions, re-check authorization and relevant business rules when the server processes the action. A request that was valid when queued may no longer be valid after an account change, permission change, or resource update.

## Protecting data on the device

The backend is only part of the system. Mobile apps should minimize what they store locally and protect what they must retain.

- Store credentials and refresh tokens using platform secure-storage facilities rather than plain preferences or files.
- Avoid persisting sensitive response data unless the app needs it. Define cache expiration and clearing behavior for logout, account switching, and remote session revocation.
- Do not include secrets in source code, build configuration delivered to users, or app logs.
- Consider the exposure of screenshots, clipboard contents, notifications, and app-switcher previews for sensitive screens.
- Use platform protections, such as app sandboxing and supported data-protection features, as defense in depth—not as a substitute for server-side controls.

A device integrity or app-attestation signal may help a backend assess risk or apply additional checks. It should not be treated as proof that a request is harmless or as the only way to authorize access: signals can be unavailable, misconfigured, or subject to bypass. Provide a considered path for legitimate devices that cannot produce the signal.

## Common design mistakes

### Trusting a bundled secret

A shared API key or signing secret inside an app can be extracted and reused. Do not use it to grant broad access. If a value is needed to identify an app version or installation, treat it as a low-trust signal and combine it with real user authentication, authorization, and abuse controls.

### Treating CORS as API access control

CORS is a browser mechanism governing whether web pages can read certain cross-origin responses. Native mobile clients are not governed by browser CORS enforcement. CORS configuration does not replace authentication, authorization, or request validation.

### Relying on hidden endpoints or client-side checks

An endpoint is not protected because it is undocumented, and a control is not enforced because the app hides a button. Assume users can inspect the app and construct requests themselves. Enforce permissions on every relevant backend operation.

### Logging credentials or sensitive payloads

Logs can be copied to analytics systems, crash platforms, support tools, and long-term storage. Redact authorization headers, tokens, passwords, and unnecessary personal data. Restrict log access and retention, and avoid recording full request bodies by default.

## A practical review checklist

Before releasing a mobile API or a significant change, check that:

1. All production traffic uses HTTPS with normal certificate validation.
2. Sign-in uses a flow suitable for a public native client, such as authorization code with PKCE where applicable.
3. The backend validates tokens and checks permissions for each resource and action.
4. Object-level access tests cover users who attempt to read or modify another user’s records.
5. Inputs, uploads, response fields, and request sizes have explicit limits.
6. Sensitive and expensive endpoints have appropriate rate and abuse controls.
7. Retries cannot accidentally repeat consequential operations without a defined policy.
8. Tokens and sensitive cached data are protected on-device and excluded from logs.
9. Security tests cover older app versions and direct API calls, not only the current app interface.
10. Session revocation, account deletion, and credential changes have defined effects on existing tokens and cached data.

Automated tests can verify authorization rules at the API layer. Include negative cases—for example, a user with a valid token requesting a resource owned by someone else. Review logs and monitoring for useful security signals, while ensuring telemetry does not itself expose secrets.

## Frequently asked questions

### Should a mobile app use an API key?

An embedded key can be extracted, so it should not be considered a secret or used alone to authorize access. It may serve as a limited identifier or abuse signal, but user authentication, server-side authorization, and rate controls must protect the API.

### Is JWT the best token format for a mobile backend?

Not universally. A signed JWT can allow a service to validate claims locally, but its lifetime and revocation behavior need to fit the system. Opaque tokens can support centralized validation and session control. Choose based on your identity provider, architecture, operational needs, and threat model; validate tokens correctly either way.

### Does certificate pinning make a mobile API secure?

No single control makes an API secure. Pinning can add protection in some threat models, but it requires careful certificate rotation and recovery planning and may be bypassed on a compromised device. It does not replace TLS validation, token security, or backend authorization.

### How should an API handle an expired access token?

Return a clear authentication error, commonly HTTP `401 Unauthorized`, without exposing sensitive details. The client can attempt the supported refresh flow when appropriate. If refresh fails or the session has been revoked, require sign-in again and clear locally stored credentials according to the app’s session policy.

## Conclusion

Secure API security for mobile backends starts with a straightforward principle: the device is a client, not an authority. Authenticate users with suitable flows, validate credentials on the server, and check access to every resource and action. Combine those fundamentals with careful input handling, abuse controls, safe token storage, and deliberate retry behavior.

No single mobile or API control covers every risk. A layered design—backed by tests that exercise direct, unauthorized, and repeated requests—helps keep the backend secure even when the client is inspected, modified, or replaced.
