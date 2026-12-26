# API Request Signing Patterns

API request signing lets a server check whether a request was created by a party with an authorized key and whether specified parts of the request changed in transit. It is useful for server-to-server APIs, webhooks, and other integrations where ordinary API credentials alone do not provide the integrity checks you need.

The details matter. If the client and server construct different representations of the same request, legitimate calls can fail. If they leave important fields unsigned or accept stale signatures, an attacker may be able to alter or replay requests. This guide explains common **api request signing patterns** and provides a practical workflow for evaluating and improving them in an environment you own or are authorized to test.

## What request signing does—and does not do

A request signature is a cryptographic value calculated from a key and a defined representation of a request. The server independently calculates the expected value and compares it with the one received. A valid signature can provide evidence that:

- The request was produced by a party with access to the relevant signing key.
- The signed components have not changed since the signature was created.

Signing does **not** encrypt the request. Use TLS to protect data in transit. Signing also does not automatically prevent replay: a captured, valid request may be sent again unless the design includes freshness checks and replay controls. Nor does a valid signature establish that the requested action is safe or authorized for that client. The API still needs authentication, authorization, input validation, and appropriate business-logic controls.

## Common API request signing patterns

### HMAC with a shared secret

With a keyed-hash message authentication code (HMAC), the client and server share a secret. Both use that secret and the same canonical request representation to calculate a signature, commonly with SHA-256. Because the secret can generate valid signatures, it must remain confidential on both sides.

HMAC is often straightforward for service integrations, but distributing and rotating shared secrets requires care. A compromise of a client secret can let an attacker create signatures for that client until the key is revoked or replaced.

### Asymmetric signatures

With an asymmetric scheme, the client signs with a private key and the server verifies with the corresponding public key. The server does not need the private signing key, which can simplify verification across services or partners. The design still depends on securely protecting private keys and correctly associating public keys with client identities.

Choose a well-supported signature algorithm and library. Do not let an untrusted request choose an arbitrary algorithm, and do not implement cryptographic primitives yourself.

### Standardized HTTP signature schemes

Before defining a custom format, check whether an established protocol fits your integration. The HTTP Message Signatures specification, RFC 9421, defines a framework for signing selected HTTP message components. Cloud providers and other platforms may also define their own signing schemes, such as AWS Signature Version 4. These schemes are not interchangeable: follow the relevant specification exactly, including its canonicalization and verification rules.

## The canonicalization problem

Signing requires the sender and verifier to agree on precisely which bytes or fields are covered and how they are represented. This representation is often called the canonical request or signing string. A design should document it as a protocol, not leave it implicit in application code.

Decisions commonly include:

- **Method:** whether it is uppercased and how nonstandard methods are handled.
- **Target:** how the path and query are represented, including percent-encoding, repeated parameters, ordering, and empty values.
- **Authority:** whether the host and port are signed, and how trusted proxies affect the value.
- **Headers:** which headers are included, how whitespace and repeated values are handled, and whether header names are normalized.
- **Body:** whether the exact received bytes or a digest of them is signed. Parsing and reserializing JSON can change whitespace, key order, or number formatting.
- **Freshness data:** which timestamp, nonce, or request identifier is included.
- **Encoding and format:** how the signing string and resulting signature are encoded.

The server should verify the representation defined by the protocol. Avoid “helpful” transformations that differ between the client, proxy, framework, and verifier. For example, if one component decodes a path before verification and another signs the encoded path, the same apparent URL may produce different signatures—or create ambiguity about which resource was signed.

## A small illustrative HMAC example

The following example demonstrates the mechanics of signing a method, target, host, timestamp, nonce, and body digest. It is **not** a standard protocol or a drop-in production scheme. For production integrations, prefer a suitable standard or a protocol already supported by both parties, and define every canonicalization and verification rule explicitly.

```python
import hashlib
import hmac
import secrets
import time

secret = b'replace-with-a-secret-from-a-secure-store'
method = 'POST'
target = '/v1/payments?mode=fast'
host = 'api.example.test'
timestamp = str(int(time.time()))
nonce = secrets.token_urlsafe(16)
body = b'amount=1250&currency=USD'
body_hash = hashlib.sha256(body).hexdigest()

canonical = '\n'.join([
    method,
    target,
    host,
    timestamp,
    nonce,
    body_hash,
])
signature = hmac.new(
    secret,
    canonical.encode('utf-8'),
    hashlib.sha256,
).hexdigest()

headers = {
    'X-Key-Id': 'client-42-key-3',
    'X-Signature-Timestamp': timestamp,
    'X-Signature-Nonce': nonce,
    'X-Content-SHA256': body_hash,
    'X-Signature': signature,
}
```

A verifier must reconstruct the same canonical value from the request it actually receives, look up the key using a trusted key identifier, and compute the expected HMAC. Compare signatures using a constant-time comparison function provided by the language or cryptography library. Do not accept an unknown key, missing signed field, malformed digest, or unsupported algorithm as a successful verification.

This example does not define a complete wire protocol. For instance, a real API may also need to sign `Content-Type` or other headers that affect request interpretation. Specify whether the target is the exact raw path and query or a precisely defined normalized form. Make the client and server follow that one rule, and test it through the actual proxy and framework stack.

## Practical workflow for evaluating signing in an authorized environment

Run this assessment only against systems you own or have explicit permission to test. Use a staging environment and test accounts where possible. Avoid sending replay or tampering tests to production unless they are explicitly approved and controlled.

### 1. Define scope and expected behavior

Record the API hosts, routes, HTTP methods, client identities, signing implementation, and key-management process in scope. Identify which requests must be signed and what the API should return for missing, invalid, expired, or replayed signatures. Confirm that tests cannot trigger unintended payments, account changes, notifications, or other side effects.

### 2. Review the protocol and implementation

Read the signing specification and trace how the client builds the signature and how the server verifies it. Confirm that the specification defines the signed components, canonicalization, digest and signature encodings, timestamp rules, nonce behavior, key selection, and error handling. Check whether a gateway or reverse proxy rewrites paths, hosts, or headers before the verifier sees them.

Look for implementation pitfalls such as signing a parsed-and-reserialized body while verifying raw bytes, trusting a caller-controlled host header, accepting multiple ambiguous encodings, or choosing a verification algorithm based on an untrusted header.

### 3. Capture a known-good request

Send one legitimate request in staging and record the method, raw target, relevant headers, exact body bytes, key identifier, timestamp, nonce, and response. Keep secrets and personal data out of shared logs. Use this request as the baseline for controlled negative tests.

A request might have a shape like this; the signature value is only a placeholder:

```http
POST /v1/payments?mode=fast HTTP/1.1
Host: api.example.test
X-Key-Id: client-42-key-3
X-Signature-Timestamp: 1735689600
X-Signature-Nonce: example-nonce
X-Content-SHA256: <hex-encoded-body-digest>
X-Signature: <signature>
Content-Type: application/x-www-form-urlencoded

amount=1250&currency=USD
```

Use an HTTP client or test harness that preserves the request components as required by the protocol. A client may normalize a URL or headers before transmission, so compare what the signer calculated with what the server actually receives.

### 4. Change one signed component at a time

Starting from the known-good request, make a single controlled change while keeping all other fields fixed. Test the method, path, query, host or authority, signed headers, timestamp, nonce, and body independently. For a body test, change one byte without updating the digest or signature. For a query test, try changes such as reordering parameters only if the API’s documented canonicalization makes that case meaningful.

A correctly implemented verifier should reject changes to signed data. If a change is accepted, establish whether the field was intentionally excluded, normalized by design, or accidentally omitted. Do not treat every byte difference as a vulnerability without checking the documented protocol; some schemes intentionally canonicalize equivalent representations.

### 5. Test freshness and replay controls

Within the authorized test window, submit the same valid request twice. Verify that the documented policy is enforced: for example, a nonce may be accepted only once for a client within a defined time window. Also test timestamps just inside and outside the allowed clock-skew window, and check behavior for missing or malformed freshness fields.

A timestamp alone limits how long a captured request might remain useful, but it does not make a request unique. If the operation must not be repeated, use a replay defense appropriate to the system, such as server-side nonce tracking or an idempotency mechanism. Coordinate time-window tests carefully to avoid unintended effects.

### 6. Check key selection, rotation, and failure handling

Test unknown key identifiers, revoked keys, expired keys, and the planned overlap period during rotation. Confirm that a key identifier selects a key already associated with a known client; it must not let the caller supply key material or choose a weaker algorithm. Ensure that failures do not fall back to unsigned authentication paths unintentionally.

Verify that error responses do not reveal secrets, expected signatures, or sensitive key details. Operational logs should help identify verification failures without recording raw secrets or complete sensitive payloads.

### 7. Test the real request path

Repeat representative tests through the same load balancer, API gateway, proxy, and application path used by clients. Confirm which component performs verification and whether any intermediary changes signed fields. Exercise valid requests as well as tampered requests after deployment changes to routing or header handling.

## Remediation and validation checklist

If testing finds a weakness, prioritize remediation based on the affected operations and exposure. Common improvements include:

- Define one unambiguous signing protocol and document canonicalization, signed components, encodings, and failure behavior.
- Sign every request component that affects routing, identity, interpretation, or the operation’s security. Verify body integrity against the exact bytes or digest defined by the protocol.
- Enforce a timestamp window and a replay strategy appropriate to the operation. Store nonces with suitable client scoping and expiry if the protocol requires one-time use.
- Use approved cryptographic libraries and fixed, supported algorithms. Compare MACs or signatures using the library’s safe verification functions.
- Store keys in an appropriate secret-management or key-management system, restrict access, support revocation, and test key rotation. Do not place secrets in source control, client-side browser code, or diagnostic logs.
- Bind each key to a client identity and enforce authorization separately after successful signature verification.
- Use TLS, rate limits, monitoring, and input validation alongside request signing; signing is not a replacement for these controls.
- Add regression tests for valid requests, each signed-field mutation, expired timestamps, duplicate nonces, unknown keys, and key rotation. Re-run them after changes to clients, gateways, frameworks, or canonicalization code.

## Troubleshooting common signature failures

**The client and server calculate different signatures.** Compare the canonical values component by component in a safe test environment. Check whitespace, line endings, encoding, header duplication, query ordering, percent-encoding, host and port, and whether either side transformed the body.

**Valid requests fail only behind a proxy.** Determine which host, path, and headers the signer uses and which values reach the verifier. Configure trusted proxy behavior narrowly, or use the original request components through a documented mechanism. Do not blindly trust forwarding headers from arbitrary clients.

**Failures occur intermittently during rotation.** Check key identifiers, deployment timing, caches, and the intended overlap period. Ensure that old keys stop verifying when the overlap ends and that rollback procedures do not silently reactivate revoked keys.

**A request succeeds when a field is changed.** Confirm that the field is supposed to be covered by the protocol and that the test reached the component responsible for verification. If the field affects routing or request meaning but is not protected, update the protocol and add a regression test.

## FAQ

### Does request signing replace API authentication?

Not by itself. A signature proves possession of a signing key for the signed request components. The service still needs to map that key to an identity, enforce authorization, and validate the requested operation.

### Does signing prevent replay attacks?

Not automatically. A captured signed request may remain valid unless the protocol includes freshness checks and the server enforces them. A timestamp can limit the acceptance period; a nonce or operation-specific idempotency control can provide additional replay protection.

### Should I create a custom signing scheme?

Prefer a well-supported standard or an established provider protocol when it meets your needs. A custom scheme creates ongoing responsibilities for canonicalization, compatibility, key rotation, testing, and secure implementation. If a custom protocol is unavoidable, specify it precisely and test edge cases on both client and server.

### Should I sign the entire request body?

The verifier must validate the body integrity promised by the protocol. Signing a digest of the exact body bytes is one common approach. If the API instead signs a canonical representation, define that transformation precisely; parsing and reserializing structured data can produce different bytes and ambiguous results.

## Conclusion

Effective API request signing depends on more than choosing HMAC or an asymmetric key. The protocol must define exactly what is signed, how both sides canonicalize it, how keys are managed, and how freshness and replay are handled. Evaluate those behaviors with controlled, one-change-at-a-time tests in an authorized environment, then remediate gaps and preserve the tests as regression coverage. Done carefully, signing can add a useful integrity and client-authenticity control as part of a broader API security design.
