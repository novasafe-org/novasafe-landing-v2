# OAuth Token Audience and Scope Validation

An OAuth access token is useful only when the resource server receiving it can determine whether it was issued for that service and what the caller is allowed to do. Two checks help answer those questions: **audience validation** and **scope validation**.

Audience validation asks, “Is this token intended for my API?” Scope validation asks, “Does this token permit this operation?” Applying both checks reduces the risk of accepting a token meant for another service or allowing a caller to perform actions beyond its authorization.

This guide explains how the checks differ, how they fit into API request handling, and how to implement them without treating a valid token as automatically authorized for every resource.

## Audience and scope answer different questions

An OAuth access token carries authorization information from an authorization server to a resource server. Depending on the system, it may be a signed JWT or an opaque value that the API must introspect or otherwise validate.

| Check | Question | Example |
|---|---|---|
| Audience (`aud`) | Is this token intended for this API or resource? | `https://api.example.com/orders` |
| Scope | Is this token allowed to perform this type of action? | `orders:read` |

A token can have a valid signature and still be inappropriate for a particular API. For example, a token intended for a billing service should not be accepted by an orders service just because both services trust the same issuer. Similarly, a token intended for the orders API might be valid for that API but lack the scope needed to create an order.

A useful mental model is:

1. **Validate the token**: establish that it is authentic, current, and issued by a trusted authorization server.
2. **Validate the audience**: establish that the token is meant for this resource server.
3. **Authorize the operation**: establish that the token grants the required scope and that any additional access rules are satisfied.

## What audience validation does

The audience identifies the resource server or resource for which a token was issued. In a JWT, this is commonly represented by the `aud` claim. Depending on the token format and profile, `aud` can be a string or an array of strings.

A resource server should compare the audience against an identifier it controls and expects. That identifier might be a URI or another agreed value; it does not have to be the API’s public URL. The authorization server and resource server need a consistent configuration for it.

For example, a token might contain:

```json
{
  "iss": "https://identity.example.com/",
  "aud": "https://api.example.com/orders",
  "scope": "orders:read orders:create"
}
```

The orders API should accept the token only if its configured audience matches the token’s audience according to the token profile and validation library in use. Do not accept a token merely because its `aud` claim exists, contains a familiar substring, or names a different service operated by the same organization.

### Avoid overly broad audiences

If one token is accepted by unrelated APIs, a token stolen from one context may be usable in another. Prefer audiences that identify the intended resource server, and have the authorization server issue tokens for the resource the client needs. Where a token profile permits multiple audiences, each accepting service should be deliberately configured to trust that token; multiple audiences should not become a shortcut for treating all APIs as interchangeable.

Audience validation is not a replacement for signature validation. For JWTs, verify the signature using trusted keys and an explicit algorithm policy, and validate relevant claims such as issuer and expiration. For opaque tokens, use the issuer’s supported validation mechanism, such as token introspection, and check the returned resource or audience information when available. Never trust claims obtained by merely decoding a JWT without verifying it.

## What scope validation does

A scope expresses a kind of permission associated with an access token. Examples include `orders:read`, `orders:create`, or `profile`. The authorization server defines the meaning of its scope names, and the API must enforce that meaning.

In OAuth requests, scopes are represented as a space-delimited list. A token may carry granted scopes in a `scope` claim or in an introspection response, depending on the token format and implementation. Other claim names, such as `scp`, are used by some providers but are not interchangeable by assumption. Follow the authorization server’s documented token format.

A client may request several scopes, but the authorization server can grant fewer. The API must authorize against the permissions actually present in the validated token—not the client’s original request, a frontend setting, or an untrusted request parameter.

A scope check should be specific to the operation. For example:

- `GET /orders/123` might require `orders:read`.
- `POST /orders` might require `orders:create`.
- `DELETE /orders/123` might require `orders:delete`.

Avoid checks such as “the token has any scope” or “the scope string contains `orders`.” Those tests can accidentally treat a broader or unrelated scope as permission. Parse scope values into discrete entries and compare them to the exact required scope or documented permission rule. Scope values are case-sensitive under OAuth’s scope syntax.

## Validate the token before checking its scope

A scope claim is not trustworthy until the token itself has been validated. A typical request path looks like this:

1. Read the bearer token from the `Authorization` header over TLS.
2. Validate the token using the correct method for its format.
3. Verify the trusted issuer and expected audience.
4. Check time-related claims, such as expiration, and apply any required token-profile checks.
5. Extract granted scopes from the validated token or introspection result.
6. Check the required scope for the requested operation.
7. Apply resource-level rules, such as tenant boundaries and ownership checks.

For JWTs, use a maintained library rather than writing signature or claim-validation code yourself. The following Node.js example illustrates the core checks with the `jose` library. Configure the issuer, audience, JWKS URL, and allowed algorithm to match the authorization server’s documented access-token profile; the values below are examples.

```js
import { createRemoteJWKSet, jwtVerify } from "jose";

const issuer = "https://identity.example.com/";
const audience = "https://api.example.com/orders";
const jwks = createRemoteJWKSet(
  new URL("https://identity.example.com/.well-known/jwks.json")
);

export async function verifyAccessToken(token) {
  const { payload } = await jwtVerify(token, jwks, {
    issuer,
    audience,
    algorithms: ["RS256"]
  });

  // This example expects the issuer to represent OAuth scopes
  // as a space-delimited `scope` string.
  const scopes = typeof payload.scope === "string"
    ? payload.scope.split(" ").filter(Boolean)
    : [];

  return {
    subject: payload.sub,
    scopes
  };
}

export function hasRequiredScope(auth, requiredScope) {
  return auth.scopes.includes(requiredScope);
}
```

`jwtVerify` performs cryptographic and claim checks according to the configured options and library behavior. The algorithm shown is only an example: use the algorithm and key configuration required by your issuer, and do not select an algorithm based on an untrusted token header. A production request handler should also handle missing or malformed bearer credentials, return appropriate authentication or authorization errors, and distinguish invalid tokens from verifier infrastructure failures.

For an opaque token, do not try to parse it as a JWT. Validate it using the authorization server’s supported mechanism, then make authorization decisions using the trusted validation result. Cache introspection responses only with a deliberate expiration and revocation strategy.

## Authentication errors and authorization errors

A useful API distinction is:

- **401 Unauthorized**: authentication is missing or the token is invalid, expired, or otherwise unacceptable. A bearer-token API can use a `WWW-Authenticate: Bearer` challenge as appropriate.
- **403 Forbidden**: the token is valid for the API, but it lacks the permission required for the operation or another authorization rule denies access.

Be careful not to expose sensitive token contents or detailed validation internals in error responses or logs. If the API returns an OAuth bearer error such as `insufficient_scope`, ensure the response does not disclose more information than intended.

## Scope is not the entire authorization decision

Scopes usually describe broad permissions, not every condition for accessing a specific record. A token with `orders:read` should not automatically allow a user to read every customer’s orders. The API may also need to check:

- Whether the subject is permitted to access the requested tenant or organization.
- Whether the subject owns or is otherwise authorized for the requested object.
- Whether the client or user is allowed to use the relevant operation in the current context.
- Whether the requested action is permitted by business rules or account state.

Apply these checks at the resource server, close to the data and operation being protected. Do not assume that a trusted gateway’s checks eliminate the need for authorization in downstream services that have their own trust boundaries.

## Common implementation mistakes

### Checking only the signature

A correctly signed token can still have the wrong issuer, audience, expiration, or purpose. Validate the claims required by your token profile, not just the signature.

### Accepting any audience

Treating any present `aud` value as acceptable defeats the resource-separation purpose of audience validation. Configure the API’s expected audience explicitly.

### Using substring scope checks

A string search can match unintended values or partial names. Parse scopes and compare complete entries against the permission required by the route.

### Trusting requested scopes

The requested scope is not proof of granted permission. Authorize using the scopes in the validated token or trusted introspection result.

### Treating a valid token as sufficient access

Validity, audience, and scope are separate checks. Even when all three pass, enforce object-level and tenant-level authorization where applicable.

### Reusing tokens across services without a deliberate design

If services accept the same token, document why each service is an intended audience and which scopes each service enforces. Consider whether service-specific tokens or an explicit delegation model would better limit the effect of token exposure.

## Practical design recommendations

- **Define stable audience identifiers.** Keep authorization-server and API configuration aligned, and avoid loose matching rules.
- **Issue narrowly scoped tokens.** Request and grant only the permissions a client needs for its task.
- **Keep scope semantics documented.** Specify which routes and operations require each scope, including whether multiple scopes are required together.
- **Validate consistently.** Use a shared, maintained validation library or well-reviewed middleware, while keeping each service’s expected issuer and audience explicit.
- **Fail closed.** If the token cannot be validated or the required permission cannot be established, do not proceed with the protected operation.
- **Protect bearer tokens.** Use TLS, avoid putting tokens in URLs, keep them out of logs, and minimize their exposure in browser storage and diagnostic systems.
- **Test negative cases.** Include tokens with a wrong audience, wrong issuer, expired lifetime, missing scope, similar-but-not-equal scope, and malformed claims. Also test access to another tenant’s or user’s resource.
- **Plan key and token lifecycle behavior.** Follow the issuer’s key-rotation guidance and decide how token expiration, revocation, and introspection caching affect risk and availability.

## FAQ

### Is audience validation required if the API checks scopes?

Yes, when the token format and deployment provide audience information. Scope answers what an API operation may be allowed to do; audience helps establish which resource server the token was issued for. A scope check alone does not prove that the token was intended for your API.

### Can a token have more than one audience?

Some token formats and profiles permit multiple audience values. An API should accept such a token only when its own expected audience is present under the applicable validation rules and the issuer’s design intentionally authorizes that use. Avoid broad, accidental sharing of tokens among unrelated APIs.

### Are OAuth scopes the same as roles?

No. A scope is an authorization permission represented in the OAuth flow and token according to the issuer’s design. A role is an application-specific way to group or model permissions. An API may map scopes to internal permissions or combine them with roles, but it should define and enforce that mapping explicitly.

### Should the API accept a token that has no scope claim?

Only if the authorization server’s documented token profile and the API’s authorization design explicitly allow that token to authorize the operation. Do not interpret a missing scope claim as unrestricted access. For a scope-protected operation, treat absent required permission as a denial.

## Conclusion

OAuth token audience and scope validation protect different parts of an API’s authorization boundary. Audience validation checks that a token is intended for the resource server; scope validation checks whether it grants the permission required for an operation. Validate the token’s authenticity and relevant claims first, enforce the exact expected audience and required scopes, and then apply resource-level authorization such as tenant and ownership checks. Treating these as distinct, explicit checks makes API access easier to reason about and reduces the chance that a valid token is accepted in the wrong context.
