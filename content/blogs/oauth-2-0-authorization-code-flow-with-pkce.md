# OAuth 2.0 Authorization Code Flow With PKCE

The OAuth 2.0 authorization code flow lets an application obtain access tokens without asking users to hand over their passwords. Adding PKCE—Proof Key for Code Exchange—helps protect the flow when an authorization code could be intercepted, especially in mobile apps and browser-based single-page applications (SPAs).

This tutorial explains the roles in the flow, walks through the protocol and a practical implementation, and covers security decisions and common troubleshooting issues. The examples use placeholders: replace them with values from your authorization server and application registration.

## What the authorization code flow does

OAuth 2.0 is an authorization framework. It lets a user authorize an application to access specific resources on the user's behalf. It does not, by itself, define how to authenticate a user to an application. If you need user sign-in information, OpenID Connect (OIDC) adds an identity layer on top of OAuth 2.0.

The main participants are:

- **Resource owner:** Usually the user who grants access.
- **Client:** The application requesting access, such as a web app, SPA, or mobile app.
- **Authorization server:** Authenticates the user, obtains consent when required, and issues authorization codes and tokens.
- **Resource server:** The API that accepts access tokens and serves protected resources.

In the authorization code flow, the client sends the user to the authorization server. After authorization, the server redirects the user back with a short-lived authorization code. The client exchanges that code at the token endpoint for tokens.

The code is not itself an access token. Keeping tokens out of the browser redirect reduces their exposure in URLs, browser history, and referrer data. PKCE adds a proof that the client exchanging the code is the same client that initiated the authorization request.

## What PKCE adds

PKCE was designed to mitigate authorization-code interception. An attacker who obtains an authorization code should not be able to exchange it for tokens without the matching secret value, called the **code verifier**.

Before redirecting the user, the client creates:

1. A cryptographically random **code verifier**.
2. A **code challenge** derived from that verifier.

The client sends the challenge with the authorization request but keeps the verifier. When exchanging the authorization code, it sends the verifier to the token endpoint. The authorization server derives a challenge from the verifier and compares it with the challenge recorded for that authorization request.

Use the `S256` challenge method:

`code_challenge = BASE64URL(SHA256(code_verifier))`

The `plain` method sends the verifier itself as the challenge and does not provide the same protection against an observer who can see the authorization request. Use `S256` wherever it is supported. The verifier must be a high-entropy string of 43 to 128 allowed characters; generating it from at least 32 random bytes is a common approach.

## The protocol, step by step

A typical authorization code flow with PKCE looks like this:

1. The client generates a verifier, an S256 challenge, and a separate unpredictable `state` value.
2. The client saves the verifier and state for the current authorization transaction.
3. The client redirects the user to the authorization endpoint with `response_type=code`, its client ID, redirect URI, requested scopes, state, and PKCE challenge parameters.
4. The authorization server authenticates the user and obtains consent or applies its existing authorization policy.
5. The authorization server redirects the user to the registered redirect URI with a code and the original state value, or with an error.
6. The client checks that the returned state matches the saved state, then sends the code and verifier to the token endpoint.
7. The authorization server validates the code, client and redirect details, and PKCE proof. If valid, it returns tokens.
8. The client uses the access token to call the resource server, typically in an `Authorization: Bearer` header.

A simplified authorization request looks like this:

```text
https://auth.example.com/authorize?
  response_type=code&
  client_id=example-client&
  redirect_uri=https%3A%2F%2Fapp.example.com%2Foauth%2Fcallback&
  scope=orders.read&
  state=RANDOM_STATE_VALUE&
  code_challenge=BASE64URL_SHA256_CHALLENGE&
  code_challenge_method=S256
```

In a real request, encode query parameter values correctly. Use the authorization server's documented endpoints and supported scopes rather than relying on the illustrative host or scope above.

## Implementing the flow in a browser-based client

For production applications, prefer a maintained OAuth or OIDC client library that supports PKCE and follows current security guidance. It can handle protocol details and edge cases that are easy to miss in a custom implementation. The following example illustrates the core mechanics; it is not a complete OAuth library.

### 1. Generate PKCE values and state

Use a cryptographically secure random number generator and the Web Crypto API. The example turns random bytes into base64url text and derives the S256 challenge.

```javascript
function base64UrlEncode(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .split("+").join("-")
    .split("/").join("_")
    .split("=").join("");
}

function randomBase64Url(byteLength = 32) {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return base64UrlEncode(bytes);
}

async function createCodeChallenge(verifier) {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(new Uint8Array(digest));
}
```

Do not replace `crypto.getRandomValues` with `Math.random`. The verifier and state need unpredictable values. The verifier should be kept private until the token exchange.

### 2. Redirect to the authorization endpoint

The following function assumes the authorization server has registered the exact redirect URI used by the application. Store the verifier and state together so they can be retrieved after the redirect.

```javascript
const oauthConfig = {
  authorizationEndpoint: "https://auth.example.com/authorize",
  tokenEndpoint: "https://auth.example.com/token",
  clientId: "example-client",
  redirectUri: "https://app.example.com/oauth/callback",
  scope: "orders.read"
};

async function beginAuthorization() {
  const verifier = randomBase64Url(32);
  const challenge = await createCodeChallenge(verifier);
  const state = randomBase64Url(32);

  sessionStorage.setItem("oauth_transaction", JSON.stringify({
    verifier,
    state
  }));

  const authorizationUrl = new URL(oauthConfig.authorizationEndpoint);
  authorizationUrl.search = new URLSearchParams({
    response_type: "code",
    client_id: oauthConfig.clientId,
    redirect_uri: oauthConfig.redirectUri,
    scope: oauthConfig.scope,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256"
  }).toString();

  window.location.assign(authorizationUrl.toString());
}
```

`sessionStorage` is shown because it is scoped to a browser tab and normally lasts for the page session. Choose storage based on your application's architecture and threat model. Any JavaScript-accessible storage can be exposed by cross-site scripting (XSS); storage choice does not make an application safe from XSS. For applications with a backend, a server-side session can keep transaction data and tokens out of browser storage.

### 3. Validate the callback and exchange the code

At the callback route, check the returned state before exchanging the code. Handle authorization errors as well as successful responses. This simplified example expects the authorization server to return parameters in the query string.

```javascript
async function handleAuthorizationCallback() {
  const params = new URLSearchParams(window.location.search);
  const returnedState = params.get("state");
  const code = params.get("code");
  const error = params.get("error");

  let transaction;
  try {
    transaction = JSON.parse(sessionStorage.getItem("oauth_transaction"));
  } catch {
    throw new Error("Could not read the saved OAuth transaction.");
  }

  if (!transaction || !returnedState || returnedState !== transaction.state) {
    throw new Error("OAuth state validation failed.");
  }

  if (error) {
    sessionStorage.removeItem("oauth_transaction");
    throw new Error(`Authorization failed: ${error}`);
  }

  if (!code) {
    throw new Error("The authorization response did not include a code.");
  }

  const verifier = transaction.verifier;
  sessionStorage.removeItem("oauth_transaction");
  window.history.replaceState({}, document.title, window.location.pathname);

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: oauthConfig.clientId,
    code,
    redirect_uri: oauthConfig.redirectUri,
    code_verifier: verifier
  });

  const response = await fetch(oauthConfig.tokenEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: body.toString()
  });

  if (!response.ok) {
    throw new Error(`Token request failed with HTTP ${response.status}.`);
  }

  return response.json();
}
```

This browser example does not include a client secret. A secret embedded in a SPA or mobile app can be extracted and cannot reliably identify that public client. If your application is a confidential server-side web client, authenticate it to the token endpoint using the method configured with the authorization server; still use PKCE as additional protection.

The token endpoint must allow the browser application's origin if the SPA calls it directly. That is a CORS requirement, not a reason to expose tokens in URLs. A backend-for-frontend design can instead perform the exchange on the server and keep tokens out of browser JavaScript.

### 4. Exchange a code with a command-line request

For testing a flow manually, the token request is an HTTP POST with form-encoded values. Use the verifier created for that specific authorization request.

```bash
curl --request POST 'https://auth.example.com/token' \
  --header 'Content-Type: application/x-www-form-urlencoded' \
  --data-urlencode 'grant_type=authorization_code' \
  --data-urlencode 'client_id=example-client' \
  --data-urlencode 'code=AUTHORIZATION_CODE' \
  --data-urlencode 'redirect_uri=https://app.example.com/oauth/callback' \
  --data-urlencode 'code_verifier=ORIGINAL_CODE_VERIFIER'
```

Do not put real authorization codes, verifiers, client credentials, or tokens into shared shell history, logs, tickets, or documentation. Authorization codes are short-lived and single-use, but treat them as sensitive while valid.

## Important design and security choices

### Use exact registered redirect URIs

Register the full redirect URI that the client uses and require an exact match during authorization and token exchange, according to the authorization server's rules. Avoid wildcard redirects and open redirectors that could forward a legitimate callback to an attacker-controlled destination. Use HTTPS for production redirect URIs.

### Keep state, PKCE, and OIDC nonce distinct

These values are related to transaction security but serve different purposes:

- **PKCE verifier and challenge:** Bind the token exchange to the client instance that began the request and help prevent code interception.
- **`state`:** Correlates the callback with the initiating browser transaction and helps defend against request forgery and response mix-ups. Generate a fresh, unpredictable value and validate it before processing the response.
- **OIDC `nonce`:** If using OpenID Connect, binds an ID token to the authentication request and helps detect replay. Validate it in the ID token.

Some OAuth security profiles and implementations can use PKCE as part of their CSRF protection, but do not assume that merely adding PKCE makes every callback safe. Follow the authorization server's guidance, validate the transaction, and use a well-maintained library. OIDC nonce is not a substitute for PKCE or state.

### Request only necessary scopes

Ask for the smallest set of scopes needed for the task. Broad or long-lived access increases the impact of token theft and may grant more access than the feature requires. The resource server must also enforce authorization; possession of a token should not bypass API-level access checks.

### Protect tokens and authorization responses

Use TLS, avoid logging query strings that contain authorization responses, and remove callback parameters from the visible page URL after processing when appropriate. Do not pass access tokens in URLs. Limit token lifetime and refresh-token privileges according to the authorization server's capabilities and your threat model. If refresh tokens are issued to a public client, follow the server's guidance for rotation or sender-constraining and store them with care.

PKCE does not prevent XSS, malicious browser extensions, compromised devices, unsafe token storage, or an attacker who can execute code in the client. It is one layer in a broader defense.

### Make the authorization server enforce PKCE

Client-side support is not enough. The authorization server should require PKCE for applicable clients, support `S256`, bind the challenge to the authorization code, verify the supplied verifier at redemption, and reject invalid or missing proofs. It should also prevent reuse of authorization codes and enforce redirect URI validation. Consult the server's configuration and protocol documentation to confirm its behavior.

## Troubleshooting common failures

- **`invalid_grant` or a failed PKCE check:** Confirm that the verifier belongs to the same authorization attempt, was not altered or decoded incorrectly, and is sent as `code_verifier`. Check that the challenge was calculated with SHA-256 and base64url encoding without padding.
- **Redirect URI mismatch:** Compare the registered URI, authorization request, and token request. Differences in scheme, hostname, port, path, or trailing slash can matter.
- **Invalid or expired authorization code:** Codes are generally short-lived and single-use. Start a fresh authorization request instead of retrying a code that may already have been redeemed.
- **State validation failure:** Check that the transaction was saved before redirect, that the callback returned to the expected browser context, and that another tab or concurrent login did not overwrite transaction data. Use transaction-specific storage when supporting multiple simultaneous requests.
- **Browser token request blocked:** Check the browser console and authorization server's CORS configuration. CORS affects whether browser JavaScript can call the token endpoint; it does not replace OAuth validation.
- **Unsupported challenge method:** Confirm that the authorization server supports PKCE with `S256`. Do not silently fall back to `plain` without assessing the security implications and server requirements.

## Frequently asked questions

### Is PKCE only for mobile apps and SPAs?

No. PKCE is especially important for public clients, which cannot keep a client secret confidential, but it can also add protection for confidential clients. Follow current OAuth security guidance and the authorization server's requirements.

### Does PKCE replace a client secret?

For a public client, a bundled client secret cannot be kept confidential and should not be treated as authentication. PKCE protects the authorization code exchange; it is not a client credential. A confidential server-side client may authenticate separately at the token endpoint and also use PKCE.

### Does PKCE replace `state`?

Do not assume so. PKCE and state serve different roles in the transaction, and correct CSRF protection depends on the complete implementation and server behavior. Generate and validate state unless your chosen, standards-based implementation explicitly handles the relevant protection for you. OIDC clients must also handle nonce validation when using ID tokens.

### Should I implement OAuth by hand?

Usually not for production. Use a maintained library that supports authorization code flow with PKCE and your platform. A hand-built flow can miss details such as transaction handling, response validation, issuer checks in OIDC, token storage, and error conditions.

## Conclusion

The OAuth 2.0 authorization code flow with PKCE keeps tokens out of the initial browser redirect and adds a verifier-based check before an authorization code can be redeemed. A secure implementation uses S256, unpredictable per-request values, exact redirect URIs, validated callbacks, and careful token handling. Pair PKCE with appropriate state and, for OIDC, nonce validation; enforce PKCE at the authorization server; and favor a maintained client library over custom protocol code.
