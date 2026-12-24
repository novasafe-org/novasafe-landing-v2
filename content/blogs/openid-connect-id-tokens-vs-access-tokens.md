# OpenID Connect ID Tokens vs Access Tokens

OpenID Connect (OIDC) and OAuth 2.0 often appear together in the same sign-in flow, so it is easy to treat their tokens as interchangeable. That shortcut can create serious security gaps: an API may accept a token intended only for a client, or an application may mistake permission to call an API for proof of a user's identity.

The distinction is straightforward once you focus on the intended recipient and purpose. An **ID token** tells an OIDC client about an authentication event. An **access token** gives a client a credential to present to a resource server, such as an API. This comparison explains how to assess openid connect tokens access tokens, spot common implementation mistakes, and choose safeguards appropriate to each token.

## The short version

| Question | ID token | Access token |
|---|---|---|
| Primary purpose | Communicate authentication information to the OIDC client | Authorize access to a protected resource |
| Intended audience | The client application identified by the `aud` claim | The resource server or API that will accept it |
| Typical recipient | The client that initiated the OIDC sign-in | An API or other resource server |
| Format | A signed JWT in standard OIDC flows | May be a JWT or an opaque string |
| Common checks | Signature, issuer, audience, expiration, and flow-specific checks such as `nonce` | Signature or introspection, issuer, API audience, expiration, and required permissions |
| Suitable as an API bearer credential? | No, unless a separate, explicit protocol design says otherwise | Yes, when issued for that API and validated according to its rules |

A token’s format does not establish its purpose. A JWT is not automatically an access token, and a token that can be decoded is not necessarily authentic or valid.

## What an OpenID Connect ID token does

OIDC is an identity layer built on OAuth 2.0. In an OIDC sign-in flow, the identity provider (also called the OpenID Provider, or OP) issues an ID token to the client. The token contains claims about the authentication event and the subject, such as a stable subject identifier in `sub`.

An ID token is intended for the client whose identifier appears in its `aud` claim. The client validates it to determine whether the identity provider issued a valid assertion for the expected sign-in flow. Depending on the flow and the claims present, the token may also convey information such as when authentication occurred (`auth_time`) or which authentication context was used (`acr`).

An ID token is not a general-purpose profile document. Its claims depend on the provider and requested scopes. An application that needs additional user information may use the OIDC UserInfo endpoint, presenting an access token as specified by the provider. Do not send an ID token to UserInfo as if it were an access token.

### Core ID token validation checks

A client should use a maintained OIDC library and follow the provider’s discovery metadata and signing-key configuration. Typical checks include:

- **Signature:** Verify using trusted keys for the expected issuer and an allowed signing algorithm. Do not trust a token just because it decodes.
- **Issuer (`iss`):** Match the expected identity provider exactly.
- **Audience (`aud`):** Confirm that the client’s registered identifier is an intended audience. If there are multiple audiences, apply the applicable OIDC rules, including checking `azp` where required.
- **Expiration (`exp`):** Reject expired tokens, allowing only small, deliberate clock-skew tolerance.
- **Issued-at (`iat`):** Apply reasonable time and freshness checks where appropriate.
- **Nonce:** If the client sent a nonce in the authentication request, verify that the returned ID token contains the matching value. This helps bind the response to the initiating request.
- **Flow-specific requirements:** Validate any other required claims and response parameters for the OIDC flow in use.

The `state` parameter is also important in the authorization response. It is a request-correlation and cross-site request forgery (CSRF) defense, not a claim that replaces ID token validation. Keep these checks distinct and use a library that implements the protocol correctly.

## What an access token does

An access token represents authorization to access a protected resource. The client presents it to the intended resource server, often in an HTTP header such as `Authorization: Bearer <token>`. The API then decides whether the token is valid for that API and whether it grants the requested operation.

Access tokens are defined by OAuth 2.0, not by OIDC. An OIDC sign-in flow may issue both an ID token and an access token, but they serve different recipients. Access tokens can be opaque strings that an API checks through introspection, or self-contained tokens such as JWTs that the API validates locally. The authorization server’s documentation and the resource server’s token profile determine how to handle them.

An access token may include scopes, roles, or other authorization data, but there is no single universal claim format for every access token. A scope such as `orders:read` is meaningful only if the API’s authorization rules define it and the token is issued for that API.

### Core access token validation checks

The resource server should validate the token using the issuer’s documented approach. Depending on the token format, this usually means verifying the signature and claims locally, or calling a trusted introspection endpoint. Checks commonly include:

- **Issuer:** Confirm that the token came from a trusted authorization server.
- **Audience or resource:** Confirm that the token is intended for this API, not merely for some client or another service.
- **Expiration and time claims:** Reject expired tokens and apply bounded clock-skew handling.
- **Signature or introspection result:** For JWTs, verify the signature against trusted keys and enforce the issuer’s allowed algorithms. For opaque tokens, use the authorized introspection mechanism and handle inactive tokens as invalid.
- **Permissions:** Require the scopes, roles, or other authorization attributes needed for the requested action. Authentication alone does not grant every API permission.
- **Token type and profile:** Follow the provider’s access-token format. If the issuer uses a defined profile, enforce its applicable requirements rather than assuming every JWT has the same structure.

A valid token is not a substitute for authorization logic. The API still needs to check the requested action, the relevant resource, and any tenant or ownership boundaries.

## Why the two tokens are not interchangeable

The decisive question is **who is supposed to accept the token, and for what purpose?** An ID token is an assertion for the OIDC client. An access token is a credential for a resource server. Reusing one where the other is expected can cross a security boundary.

For example, a web application may receive an ID token whose audience is `web-client-123`. If an orders API accepts that token without checking its audience and intended token type, it may treat a client-directed authentication assertion as API authorization. The fact that the token has a valid signature does not make it appropriate for that API.

The reverse mistake also matters. An access token may authorize access to an API without being a complete or reliable identity assertion for the client’s sign-in session. Its claims may be different, its audience may be the API, and its lifecycle may be controlled for resource access. Do not use it as a replacement for validating the OIDC authentication response.

## Common implementation failure modes

### 1. Sending the ID token to an API

A frontend obtains an ID token and places it in a bearer header because it is a JWT. The API accepts it after checking only the signature or expiration. This ignores its intended audience and purpose.

**Safer approach:** Send the access token issued for the API. The API should verify that it is an acceptable credential for that resource and enforce its permissions.

### 2. Decoding a JWT and trusting its claims

Base64url decoding reveals a JWT’s contents, but decoding does not verify the signature, issuer, audience, or expiration. A client-side UI may decode claims for display, but that is not a security decision.

**Safer approach:** Use a vetted library to validate tokens at the component responsible for the decision. Do not authorize API requests based on claims that have only been decoded.

### 3. Checking the signature but not the audience

A token can be correctly signed by a trusted identity provider and still be intended for a different client or API. Signature verification answers who signed it, not whether this recipient should accept it.

**Safer approach:** Configure the expected audience for every relying party and resource server. Keep client and API audiences distinct unless a documented design explicitly requires otherwise.

### 4. Assuming every access token is a JWT

Some providers issue opaque access tokens. Trying to parse one as a JWT, or writing custom code that assumes a particular set of JWT claims, can cause outages or unsafe fallback behavior.

**Safer approach:** Follow the issuer’s access-token documentation. Use introspection when required, and fail closed when validation is unavailable or the token is inactive.

### 5. Treating scopes as sufficient authorization

A token can include a broad scope while the API still needs to check which account, record, tenant, or operation the caller may access.

**Safer approach:** Use scopes as one input to authorization. Apply object-level and tenant-level checks on every relevant request.

### 6. Accepting tokens without considering revocation and exposure

A bearer token can be used by whoever possesses it until it expires or is otherwise rejected. A long token lifetime or accidental logging increases the potential impact of exposure.

**Safer approach:** Use short, appropriate access-token lifetimes where supported, protect tokens in transit and storage, avoid logging credentials, and use the provider’s revocation or session controls when the use case requires them. Understand that locally validated JWTs may not reflect revocation immediately unless the design includes a revocation mechanism.

## A practical assessment workflow for developers

When reviewing an application or an API integration, work through these questions:

1. **Identify each token and its recipient.** Record which component receives the ID token and which resource receives each access token. Confirm that the API’s expected audience matches the token’s intended resource.
2. **Trace the flow.** Determine which OIDC or OAuth flow is used, how the client correlates the response, and where tokens are stored and transmitted. For browser-based applications, use current OAuth security guidance and avoid exposing long-lived credentials unnecessarily.
3. **Document validation ownership.** The OIDC client validates the ID token for sign-in. Each resource server validates the access token it receives. Do not assume validation in one component carries over to another.
4. **Check the actual token contract.** Confirm whether access tokens are JWTs or opaque, which issuer and audience are expected, which algorithms and keys are supported, and how scopes or other permissions are represented.
5. **Test negative cases.** Verify that the system rejects a wrong-audience token, an expired token, an invalid signature, a token from an untrusted issuer, a missing required scope, and an ID token presented to an API.
6. **Review operational handling.** Check for tokens in logs, analytics, browser storage, error reports, URLs, and support artifacts. Ensure key rotation and issuer metadata updates are handled safely.
7. **Keep decisions proportionate.** A low-risk display feature may need fewer claims than a high-impact transaction. Require stronger authorization checks where a request can expose sensitive data or change important resources.

## Example: validating a JWT access token in Node.js

The following illustrates the shape of local JWT verification with the `jose` library. It assumes the issuer documents that its access tokens are JWTs, publishes compatible signing keys, and uses the specified issuer and API audience. It is not a universal validator for every OAuth provider or token profile.

```js
import { createRemoteJWKSet, jwtVerify } from 'jose';

const issuer = 'https://identity.example.com/';
const apiAudience = 'https://api.example.com';
const jwks = createRemoteJWKSet(
  new URL('https://identity.example.com/.well-known/jwks.json')
);

export async function verifyApiAccessToken(token) {
  const { payload, protectedHeader } = await jwtVerify(token, jwks, {
    issuer,
    audience: apiAudience,
    algorithms: ['RS256']
  });

  // Apply the issuer's documented access-token profile here.
  // Require the permission needed by the specific endpoint.
  const scopes = String(payload.scope ?? '').split(' ').filter(Boolean);
  if (!scopes.includes('orders:read')) {
    throw new Error('Insufficient scope');
  }

  return { subject: payload.sub, header: protectedHeader, claims: payload };
}
```

The configured algorithm is only an example; use the algorithm(s) supported and documented by the issuer, and do not accept algorithms merely because a token requests them. The verifier must also distinguish the expected access-token profile from other tokens issued by the same provider. If the issuer’s profile defines a type header or other required claims, enforce those rules. A successful generic JWT verification alone does not prove that a JWT is an access token.

For opaque tokens, do not apply this JWT code. Use the provider’s supported introspection flow from a trusted server-side component, authenticate that component as required, and verify that the returned token is active and appropriate for the resource.

## Security design recommendations

- **Use separate validation paths.** Validate ID tokens in the OIDC client and access tokens at the resource server. Share trusted configuration where appropriate, but do not share assumptions about purpose or audience.
- **Request only needed permissions.** Use narrowly scoped access tokens and enforce permissions at the API boundary.
- **Protect bearer credentials.** Use TLS, avoid putting tokens in URLs, redact them from logs, and limit access to token-bearing storage and diagnostics.
- **Handle key rotation safely.** Use trusted discovery and JWKS metadata or the issuer’s documented key distribution mechanism. Do not accept arbitrary keys supplied with a token.
- **Fail closed.** If required validation cannot be completed, do not treat the token as valid. Avoid fallback paths that accept an ID token or skip audience checks.
- **Plan for browser and mobile clients.** These clients are public clients and cannot safely keep a static client secret confidential. Use an appropriate flow and secure token-handling practices for the platform.
- **Monitor behavior without collecting secrets.** Log validation outcomes and useful request context, but never log complete tokens or other credentials.

## FAQ

### Can an ID token be used to call an API?

Normally, no. An ID token is meant for the OIDC client, while an API should receive an access token issued for that resource. A valid signature does not change the token’s intended audience or purpose.

### Are access tokens always JWTs?

No. They may be opaque or self-contained JWTs. The API must follow the authorization server’s documented format and validation method rather than assuming it can decode every access token.

### Can I use an access token to identify the signed-in user?

An access token may contain a subject or other claims, but it is primarily an authorization credential for a resource. Do not treat it as a substitute for the client’s OIDC authentication validation. Use the ID token for the OIDC client’s sign-in decision and apply the API’s own documented identity and authorization rules.

### Does validating a JWT signature make the token safe to accept?

No. The verifier must also check the expected issuer, audience, time validity, token profile, and required permissions. A correctly signed token can still be expired or intended for another recipient.

### What is the difference between `state` and `nonce`?

`state` correlates an authorization response with the client’s request and helps protect against request-forgery attacks. An OIDC `nonce` binds the ID token to the authentication request. They serve related but distinct purposes, so use and validate each as required by the flow.

## Conclusion

In OpenID Connect, ID tokens and access tokens may arrive together, but they answer different questions. An ID token supports the client’s authentication decision; an access token is presented to a resource server for API authorization. Assess each token by its issuer, intended audience, format, validation requirements, and permissions—not by the fact that it looks like a JWT.

For safer API security, keep token purposes separate, validate tokens at the component that consumes them, test rejection cases, and enforce authorization at the resource level. Those practices help teams avoid the most common token mix-ups while keeping controls appropriate to the application’s risk.
