# JWT Algorithm Confusion Explained

JSON Web Tokens (JWTs) are widely used to carry claims between applications and APIs. Their compact format can make them look self-describing, but a token’s header is still input supplied by whoever presents the token. Treating that header as trusted configuration can create a serious API security flaw: **JWT algorithm confusion**.

This guide explains how confusion attacks work, compares common signing approaches, and gives developers practical criteria for choosing a defensive design. The central rule is simple: a verifier must decide which algorithms and keys it trusts through its own configuration—not by blindly following the token.

## What is JWT algorithm confusion?

A signed JWT is commonly a JSON Web Signature (JWS) with three Base64URL-encoded parts:

```text
header.payload.signature
```

The header may identify a signing algorithm, for example:

```json
{"alg":"RS256","typ":"JWT"}
```

The `alg` value describes how the token’s signature was created. It does **not** prove that the token is trustworthy, and it must not be allowed to choose the verifier’s security policy.

Algorithm confusion occurs when a verifier accepts an algorithm or key interpretation that the application did not intend. A classic example involves a system that expects an RSA-signed token but also accepts an HMAC algorithm. RSA verification uses a public/private key pair; HMAC uses a shared secret. If the verifier mistakenly treats an RSA public key as an HMAC secret after accepting a token that declares an HMAC algorithm, an attacker may be able to create a valid-looking signature using the public key, which is not secret.

Whether a particular exploit works depends on the JWT library, its version, its key-handling rules, and the application’s configuration. The underlying defensive lesson applies regardless: do not let untrusted token metadata expand the set of algorithms or keys accepted by a verifier.

## Why the JWT header is not a trust decision

The JWT header is part of the token presented by the client. An attacker can construct a token with a different `alg` value, alter other header fields, or provide a token with an unsupported algorithm. The verifier must validate the signature and claims according to a policy established independently of that input.

A secure verification flow should:

1. Determine the expected token type, issuer, audience, and allowed algorithm from trusted application configuration.
2. Select a key only from a trusted source and only for the expected issuer and algorithm.
3. Verify the signature using the configured algorithm and key.
4. Validate required claims, including issuer and audience, as well as time-based claims such as expiration.
5. Reject the token if any check fails.

Decoding a JWT is not the same as verifying it. Many libraries can decode a token’s header and payload without checking its signature. Decoded claims must not be used for authorization until the token has been fully verified.

## Common approaches and their tradeoffs

### HMAC: shared-secret signing

With HMAC algorithms such as HS256, the same secret is used to sign and verify tokens.

**Advantages**

- Straightforward to operate when one trusted service both issues and verifies tokens.
- Verification is computationally inexpensive.

**Tradeoffs**

- Every verifier that can validate tokens must possess the signing secret. A compromised verifier may therefore enable token creation.
- The secret must be high-entropy, protected from exposure, and rotated through a planned process.
- HMAC and public-key algorithms have different key requirements. They should not be treated as interchangeable choices for the same key.

Choose HMAC when the services that need to verify tokens can appropriately share a secret and the operational model supports secure distribution and rotation.

### Asymmetric signatures: private-key signing, public-key verification

With algorithms such as RS256 or ES256, an issuer signs with a private key and verifiers validate with the corresponding public key.

**Advantages**

- Verifiers can validate tokens without receiving the signing private key.
- Public keys can be distributed to multiple services, including through a trusted JSON Web Key Set (JWKS) endpoint.

**Tradeoffs**

- Private-key storage, access control, rotation, and recovery need careful operational design.
- Public-key distribution and key selection must be tied to a trusted issuer and correctly configured.
- Asymmetric signing does not make a token safe unless the verifier also checks the signature and required claims correctly.

Choose an asymmetric approach when token verification is distributed across services that should not be able to mint tokens. Pin the expected issuer and obtain its keys from a trusted, configured source.

### “Accept whatever `alg` the token says”

This is not a safe algorithm-selection strategy. A verifier that dynamically follows the token’s `alg` without an independent allowlist may accept an unintended algorithm, key type, or key interpretation. Libraries vary in what they permit, so relying on library defaults alone is not a substitute for explicit application policy.

## A defensive verification example

The following Python example uses PyJWT and configures the expected algorithm, issuer, and audience explicitly. The public key must come from a trusted configuration or a trusted, issuer-specific JWKS process—not from arbitrary token input.

```python
import jwt

EXPECTED_ISSUER = "https://issuer.example.com/"
EXPECTED_AUDIENCE = "payments-api"
EXPECTED_ALGORITHMS = ["RS256"]

# Load this from a trusted configuration or validated JWKS cache.
public_key = load_trusted_issuer_public_key()

def verify_access_token(token: str) -> dict:
    return jwt.decode(
        token,
        public_key,
        algorithms=EXPECTED_ALGORITHMS,
        issuer=EXPECTED_ISSUER,
        audience=EXPECTED_AUDIENCE,
        options={"require": ["exp", "iss", "aud"]},
    )
```

The important detail is that `algorithms` is specified by the application. Do not replace it with a list derived from the JWT header. The key must also match the configured algorithm and expected issuer.

In a system that supports multiple issuers or keys, build the selection process around trusted configuration. For example, an issuer may be selected from a trusted route or tenant configuration, then its configured key set may be consulted. A token’s `kid` can help select a key within that already trusted set, but it is untrusted input: validate its format, restrict lookup to the intended key set, and never use it to construct an arbitrary file path, URL, or database query.

## Defensive design checklist

### 1. Set a narrow algorithm allowlist

Configure each verifier to accept only the algorithm or small set of algorithms that the application actually uses. Reject `none` for signed access tokens unless an explicitly designed, separately validated use case requires an unsecured JWT. Do not add algorithms merely for convenience or compatibility.

### 2. Keep algorithm and key types consistent

Use HMAC secrets only with the intended HMAC algorithms and asymmetric keys only with compatible signature algorithms. Avoid passing ambiguous key material to APIs that infer its meaning from token-controlled metadata. If a library offers algorithm-specific key types or verification APIs, use them.

### 3. Bind keys to issuers and token purposes

A valid signature alone does not establish that a token is intended for a particular API. Check the expected `iss` and `aud`, and validate required time claims such as `exp`. If your application handles different token classes—such as access tokens and password-reset tokens—use distinct audiences or other clearly enforced separation rules. Do not accept one token type in a context intended for another.

### 4. Treat key identifiers and remote key references as untrusted

A `kid` is a selector, not proof of key ownership. Restrict key selection to a trusted key set associated with the expected issuer. Do not follow header-provided `jku` or `x5u` URLs unless a carefully designed policy explicitly permits them and validates the destination. Unrestricted remote key fetching can create server-side request risks as well as trust confusion.

### 5. Fail closed and handle errors consistently

A missing key, unknown key identifier, unsupported algorithm, malformed token, invalid signature, or failed claim check should result in rejection. Do not fall back to a weaker algorithm or skip verification when key retrieval fails. Return an appropriate authentication failure without exposing sensitive verification details to clients.

### 6. Keep libraries current and test the policy

Use a maintained JWT library, review its guidance for algorithm and key handling, and keep it updated. Add tests for altered headers, unexpected algorithms, wrong key types, unknown `kid` values, invalid signatures, wrong issuer or audience, and expired tokens. Tests should verify that each case is rejected.

## Choosing a defensive design

Use these questions to guide the decision:

- **Who issues tokens, and who verifies them?** If many independent services verify tokens, asymmetric signatures can keep signing authority limited to the issuer. If issuance and verification are confined to a tightly controlled set of services, HMAC may be a reasonable fit.
- **How are keys distributed and rotated?** Choose an approach your team can operate securely. A design is only as strong as its secret or private-key protection and its rotation process.
- **What is the token’s intended audience and purpose?** Define those boundaries and enforce them during verification; do not rely on signature validity alone.
- **Can each verifier use a fixed policy?** Prefer a verifier configured for a specific issuer, key source, algorithm, and audience over a generic verifier that accepts many combinations.
- **What happens when a key is unavailable or unknown?** Design for rejection and a controlled operational response, not a security downgrade.

The right algorithm depends on the system’s trust boundaries and key-management capabilities. The right verification policy is always explicit, narrow, and independent of untrusted token claims.

## Troubleshooting common verification failures

- **A valid token is rejected after key rotation:** Confirm that the verifier has the intended issuer’s current public keys and that any overlap period for old keys is deliberate and bounded. Do not respond by accepting arbitrary keys or algorithms.
- **The verifier reports an unsupported algorithm:** Check the issuer’s signing configuration and the verifier’s fixed allowlist. Align them intentionally; do not derive the allowlist from the token.
- **Signature verification succeeds but authorization fails:** Check issuer, audience, expiration, and application-specific authorization claims. A valid signature does not mean a token is valid for every API or action.
- **A token works in one service but not another:** Compare each service’s issuer, audience, key source, algorithm, and required-claim configuration. Avoid broadening all verifiers just to make inconsistent configurations pass.

## FAQ

### Is the JWT `alg` header always unsafe?

No. It is useful metadata, but it is untrusted input. A verifier may inspect it, but must enforce an independently configured allowlist and use a compatible, trusted key.

### Does using RS256 automatically prevent algorithm confusion?

No. RS256 can support a sound design, but the verifier still needs a fixed algorithm policy, the correct trusted key, and proper claim validation. Asymmetric signing reduces the need to share signing secrets with verifiers; it does not replace verification controls.

### Should an API accept both HS256 and RS256?

Only if there is a clear requirement and the implementation safely separates each algorithm from its compatible key and issuer configuration. Most APIs are easier to secure when each verifier accepts a narrow, fixed algorithm set rather than a mixed set.

### Is decoding a JWT enough to read its claims safely?

No. Decoding reveals data but does not establish authenticity. Treat the claims as untrusted until signature verification and all required claim checks have succeeded.

### Can `kid` be trusted because it comes from the issuer?

Not before verification. Anyone presenting a token can supply or alter its header. Use `kid` only as a constrained selector within a trusted issuer’s configured key set, then verify the signature with the selected key.

## Conclusion

JWT algorithm confusion is a failure of trust boundaries: the verifier lets token-supplied metadata influence which cryptographic rules or keys it accepts. Prevent it by configuring a narrow algorithm allowlist, matching algorithms to the correct key types, selecting keys only from trusted sources, and validating issuer, audience, and time-based claims.

Whether you choose HMAC or asymmetric signatures, make the verification policy explicit and test that unexpected algorithms, keys, and claims are rejected. These security best practices help keep JWT authentication predictable and resilient as an API evolves.
