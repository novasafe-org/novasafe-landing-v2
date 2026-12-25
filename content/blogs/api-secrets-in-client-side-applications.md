# API Secrets in Client-Side Applications

A value placed in a browser or mobile app should be treated as visible to the person using that app. It may be bundled into JavaScript, embedded in an application package, returned by a runtime request, or exposed while the app is running. Obfuscation and minification can make a value harder to spot, but they do not make it secret.

That distinction matters when developers decide how to use API credentials. Some providers issue publishable keys that are specifically designed for client-side use. Others issue private credentials that grant broad access and must remain on a trusted server. Using the wrong kind of credential can turn an ordinary app feature into an avoidable security risk.

This guide explains what counts as an API secret, compares common defensive designs, and offers criteria for choosing one for your application.

## What is an API secret?

An API credential is a value used to identify, authenticate, or authorize a caller. Examples include:

- API keys
- Client secrets used in OAuth flows
- Access and refresh tokens
- Database passwords
- Signing keys and private keys
- Service-account credentials

Not every value called an “API key” is confidential. Some services use a **publishable key** to identify an application or project, while enforcing authorization through other controls. A **secret key**, by contrast, may let its holder access privileged operations or data. Read the provider’s documentation to understand what a particular credential permits; its name alone is not enough.

A useful rule is: **if possession of a value alone can grant access that should be limited to your service, treat it as a secret and keep it out of client-side code.**

## Why client-side secrets are not secret

Client-side applications run in an environment controlled by the user. In a web app, users can inspect downloaded JavaScript, source maps, network requests, browser storage, and runtime state. In a mobile app, a determined person can inspect the package, instrument the process, or observe its network traffic.

Build-time environment variables do not change this. In many frontend build systems, variables referenced by the app are substituted into the generated bundle. A variable named `API_SECRET` is still exposed if its value is shipped to the browser.

The same principle applies to values stored in local storage, session storage, IndexedDB, or a mobile app’s local configuration. These may be useful for particular non-secret data, but they are not safe places for a long-lived privileged credential.

Obfuscation, minification, and hiding a value in a configuration file can slow casual discovery, but they do not provide a confidentiality boundary. Likewise, CORS is a browser policy controlling which origins can read certain cross-origin responses; it does not prevent someone from extracting a credential or calling an API from another client.

## Compare the main approaches

There is no single design for every API. Choose based on the credential’s privileges, the provider’s supported authentication model, and the operations your app needs.

### 1. Keep the secret on a backend

The client calls your backend, and the backend calls the third-party API using a credential held in server-side configuration or a secrets manager.

```text
Browser or mobile app → Your backend → Third-party API
```

**Advantages**

- The privileged credential is not delivered to the client.
- The backend can enforce authorization, validate inputs, and limit which upstream operations are available.
- You can add rate limits, logging, caching, and abuse detection at a controlled boundary.

**Tradeoffs**

- You must operate and secure a backend or serverless function.
- The backend becomes an important security boundary and needs its own authentication, authorization, validation, and monitoring.
- Poorly designed proxy endpoints can still expose sensitive data or allow abuse of your upstream account.

Avoid building a generic endpoint that accepts an arbitrary upstream URL or forwards unrestricted requests. Expose specific actions, validate parameters, and authorize each operation.

### 2. Use a provider-designed publishable credential

Some APIs support browser or mobile use through a publishable key, restricted token, or client SDK. These credentials are intended to be visible, but should still be configured with the provider’s available controls, such as allowed origins, limited scopes, or product-specific restrictions.

**Advantages**

- The client can call the provider directly, reducing backend work and sometimes latency.
- The credential can be designed for public use and limited to appropriate operations.

**Tradeoffs**

- A public credential can be copied and used by others within the limits of its permissions.
- Restrictions vary by provider and may not be a substitute for authorization on sensitive data or actions.
- Usage quotas, billing exposure, and abuse remain concerns.

Use this approach only when the provider explicitly supports it and the credential’s privileges are suitable for public distribution. Do not assume a key is safe merely because the provider’s SDK accepts it in frontend code.

### 3. Use user-specific authentication and authorization

For actions performed on behalf of a signed-in user, use an identity flow designed for public clients. For OAuth, browser-based and mobile apps are public clients because they cannot reliably protect a shared client secret. Use an appropriate authorization flow, commonly Authorization Code with PKCE, as specified by the identity provider. Do not embed an OAuth client secret in the app.

The API should authorize each request based on the user’s identity and permissions. A valid token is not a reason to trust every requested resource or action: check that the user may access the specific record and perform the specific operation.

**Advantages**

- Access can be tied to an individual user and limited by scopes, audience, and expiration.
- Access can often be revoked or adjusted for a user without replacing a shared application key.

**Tradeoffs**

- Token lifecycle, storage, refresh, and revocation require careful design.
- User authentication does not replace server-side authorization checks.
- Tokens exposed through a compromised client can be used within their remaining authority and lifetime.

### 4. Use short-lived, narrowly scoped credentials where supported

A backend can sometimes issue a temporary credential for a limited task, such as uploading a file to a specific location. The backend should authenticate the requester, verify they are allowed to perform the task, and create a credential restricted by scope, resource, and time where the provider supports those controls.

Short-lived credentials reduce the window of opportunity if exposed, but they are not harmless. A credential that permits a destructive action or broad data access can still cause damage during its lifetime. Do not create a custom token scheme unless the receiving service can validate it securely and the design is well understood.

## Choosing a defensive design

Use these questions to guide the decision:

1. **What can the credential do?** If it grants privileged access, keep it server-side. If it is explicitly public and tightly constrained, direct client use may be appropriate.
2. **Who is the caller?** For user-specific actions, authenticate the user and authorize each requested resource. A shared app key cannot establish which user is making a request.
3. **Can the operation be safely exposed?** If the client must not choose arbitrary resources, amounts, permissions, or upstream operations, enforce those rules on a trusted server.
4. **What controls does the provider support?** Check for limited scopes, origin restrictions, quotas, temporary credentials, and key rotation. Confirm what each control actually enforces.
5. **What is the impact of misuse?** Consider data exposure, account changes, billing, service disruption, and the time needed to revoke or rotate a credential.
6. **Can you monitor and recover?** Plan how to detect unusual use, revoke credentials, rotate them, and investigate affected activity.

For many applications, the practical design is a combination: public configuration for client initialization, user authentication for identity, and a backend for privileged operations.

## Example: move a privileged API call behind a backend

This frontend example is unsafe if `PRIVATE_API_KEY` is a privileged credential. A frontend build may include the referenced value in files delivered to users:

```js
const response = await fetch("https://api.example.test/private-data", {
  headers: {
    Authorization: `Bearer ${import.meta.env.VITE_PRIVATE_API_KEY}`
  }
});
```

Instead, the client can call a narrow endpoint on your own service:

```js
const response = await fetch("/api/account/summary", {
  credentials: "include"
});

if (!response.ok) {
  throw new Error("Could not load account summary");
}

const summary = await response.json();
```

The backend authenticates the session, checks access, and uses the upstream secret from server-side configuration:

```js
app.get("/api/account/summary", requireUser, async (req, res) => {
  const accountId = req.user.accountId;

  const upstream = await fetch(
    `https://api.example.test/accounts/${encodeURIComponent(accountId)}/summary`,
    {
      headers: {
        Authorization: `Bearer ${process.env.UPSTREAM_API_SECRET}`
      }
    }
  );

  if (!upstream.ok) {
    return res.status(502).json({ error: "Upstream service unavailable" });
  }

  const summary = await upstream.json();
  return res.json(summary);
});
```

This sketch is not a complete production implementation. In a real service, also consider upstream timeouts, response validation, error handling that does not leak internal details, rate limits, logging that excludes credentials, and authorization rules appropriate to your data model. The example assumes `requireUser` has authenticated the request; the route must still ensure the user is entitled to the account being accessed.

## Practical handling checklist

- Keep private API keys, client secrets, signing keys, and service-account credentials out of browser bundles and mobile packages.
- Store server-side credentials in an appropriate secrets manager or protected deployment configuration. Limit access to the workloads and people that need it.
- Separate development, test, and production credentials when the provider supports it. Give each environment only the permissions it needs.
- Restrict credentials by scope, resource, origin, or network where those controls are meaningful and available. Treat restrictions as defense in depth, not proof that a secret can be published.
- Use short-lived user or task credentials when supported and appropriate. Limit token audience, scope, and lifetime.
- Never put credentials in source control, issue reports, client-visible error messages, URLs, or logs. URLs are especially likely to be recorded in history and telemetry.
- Review source maps, build output, configuration endpoints, and network traffic for unintended disclosure before release.
- Add server-side authorization and input validation. Do not rely on hidden buttons or client-side checks to protect an operation.
- Monitor usage and establish a process to revoke and rotate credentials. Rotation should include updating dependent services and checking for continued misuse.

## What to do if a secret reaches a client

Treat a privileged credential shipped to users as exposed, even if it has not been found in public. Remove it from the client, then revoke or rotate it with the provider. Review usage logs and related account activity for unexpected access, and assess what data or operations the credential could reach. Update the application to use an appropriate backend or provider-supported public credential, then remove the value from current builds and deployment configuration.

Deleting a value from the latest source revision does not remove it from previously distributed bundles, package releases, caches, or repository history. If it was committed, follow your organization’s incident process for removing it from history where appropriate, but do not treat history cleanup as a substitute for revocation.

## FAQ

### Can I hide an API key in a frontend environment variable?

No. If the frontend needs the value at runtime, it must receive it somehow. Build tools may substitute environment variables into generated assets, and runtime configuration can also be inspected. Only use client-side values that are intended to be public and appropriately restricted.

### Is a public API key always unsafe?

Not necessarily. Some services issue publishable keys specifically for client-side use. Confirm that the provider documents the key as public, understand its permissions, and configure any supported restrictions. A publishable key does not automatically authorize access to private user data or replace server-side access controls.

### Does CORS protect an API key?

No. CORS controls how browsers expose certain cross-origin responses to web pages. It does not make a credential confidential, prevent non-browser clients from making requests, or replace authentication and authorization on the API.

### Is a backend proxy automatically secure?

No. A backend can protect an upstream secret, but it must not become an unrestricted relay. Authenticate callers, authorize each operation, validate inputs, limit request rates, and avoid exposing arbitrary upstream URLs or privileged functionality.

## Conclusion

A client-side application cannot keep a shared secret from the people who run it. The right design depends on the credential’s intended use and the consequences of misuse: keep privileged secrets on a trusted backend, use provider-documented publishable credentials only for suitable client-side operations, and use user-specific authentication with server-side authorization for protected actions.

Treat client delivery as public, minimize permissions, and plan for monitoring and rotation. Those choices make API security an architectural property rather than a matter of hiding a string in the app.
