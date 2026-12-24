# Refresh Token Rotation and Reuse Detection

Refresh tokens let an application obtain new access tokens without asking a user to authenticate again. Because they can extend a session for a long time, a stolen refresh token is valuable to an attacker. Rotation limits how long a copied token remains useful: each successful refresh replaces the presented token with a new one. Reuse detection can then flag an attempt to use a token that should already have been retired.

The security benefit depends on more than issuing a new string. A robust design must track token relationships, update state atomically, handle legitimate retries and concurrent requests, and decide what to revoke when reuse is detected. This guide explains the main approaches and the tradeoffs developers should consider.

## What refresh token rotation does

In a non-rotating design, a client may use the same refresh token repeatedly until it expires or is revoked. If an attacker copies it, both the attacker and the legitimate client may be able to use it for an extended period.

With rotation, a successful refresh consumes the current token and issues a replacement:

```text
Refresh token A -> access token + refresh token B
Refresh token B -> access token + refresh token C
Refresh token C -> ...
```

Token A should no longer be accepted after it has been used. The server records enough state to know that A was consumed and that B replaced it. If A appears again, that reuse may indicate that someone copied the token before the legitimate client refreshed.

Rotation does not prevent theft. It can limit replay and provide a signal to respond to it. An attacker who uses a stolen token first may still get a valid successor; the server may detect the problem only when the legitimate client later presents the already-used token.

## How reuse detection works

A rotation system needs to distinguish a valid current token from one that has already been consumed. A common model groups related tokens into a **token family** representing one login session or authorization grant. Each rotation adds a successor to that family.

When a client presents a refresh token, the server can:

1. Look up the token by a stored verifier, such as a cryptographic hash of the token.
2. Check that it is active, unexpired, and associated with a valid grant and client.
3. Atomically mark it consumed and create its successor.
4. Return a new access token and the successor refresh token.
5. If a consumed token is presented again, record a reuse event and apply the configured response, often revoking the family.

Revoking the family is a common defensive response because the server cannot reliably tell which presenter is legitimate. It forces the user or client to authenticate again, but can also interrupt a legitimate session if the reuse was caused by a retry or race.

The OAuth 2.0 Security Best Current Practice, RFC 9700, describes refresh token rotation and sender-constrained refresh tokens as ways for authorization servers to detect refresh token replay for public clients. The right implementation depends on the client type and the deployment's threat model.

## Design approaches and tradeoffs

### Strict single-use rotation

The server accepts a refresh token once. Any subsequent use of that token is treated as reuse, and the server revokes the associated token family or otherwise invalidates the grant.

**Advantages**

- Clear token lifecycle and straightforward replay signal.
- A copied, previously used token cannot silently continue refreshing.
- Less server-side ambiguity about which token is current.

**Tradeoffs**

- Simultaneous refresh requests can cause one request to look like an attack.
- A lost response can leave a legitimate client holding only a consumed token.
- Family revocation can force a user to sign in again after a benign retry.

Strict rotation is a good fit when clients can coordinate refreshes reliably and the application can tolerate session reauthentication after suspected replay.

### Brief overlap or grace period

A server may temporarily tolerate a recently consumed token, for example to handle requests that were already in flight when another request rotated it. This reduces false alarms caused by concurrency, but it weakens the signal: a thief with the old token may also be able to use it during the overlap.

A grace period should be short, bounded, and designed around a specific client behavior. Define exactly what happens during it. Options include returning a previously created successor or allowing a limited retry under strict conditions. Simply issuing multiple independent successors can create branching token histories and make later reuse decisions harder.

Do not treat a grace period as a universal fix for races. Coordinate refreshes in the client where possible, and make any server-side tolerance explicit and observable.

### Sender-constrained refresh tokens

A sender-constrained token is bound to proof that the requester holds a specific key or other client-held credential. A copied token alone is then insufficient for use. Mechanisms such as mutual TLS or Demonstrating Proof of Possession (DPoP) can provide sender constraint when implemented and deployed appropriately.

This approach can reduce the value of a token copied without its associated key, but it adds key management and protocol complexity. It also does not make a compromised client or stolen key harmless. Rotation and sender constraint address related but distinct risks; some systems may use both.

### Expiration and session limits

Rotation is not a replacement for expiration and revocation. Set an absolute lifetime for the grant or session, and consider an inactivity limit so a dormant session does not remain usable indefinitely. These controls bound exposure even if a token has not been detected as compromised.

Choose lifetimes based on the application, client capabilities, and user experience. Document whether refreshing extends an idle deadline, an absolute deadline, both, or neither.

## A practical server-side model

For opaque refresh tokens, generate a high-entropy random value and return it only to the client. Store a verifier, usually a cryptographic hash, rather than the raw token. Since a properly generated token has high entropy, a fast cryptographic hash is commonly suitable for lookup; password hashing functions are designed for low-entropy human passwords and are generally not needed for random tokens. Protect the database and transport as well: hashing does not prevent theft of a token from a client, logs, or an unprotected channel.

A token record might contain:

```text
token_id
 token_hash
 family_id
 parent_token_id
 issued_at
 expires_at
 consumed_at
 revoked_at
 client_id or grant_id
```

The exact schema varies. The important properties are that the server can identify a token, determine whether it was consumed or revoked, link it to a grant or family, and update its state safely.

### Make rotation atomic

The consume-and-create operation must be atomic. Otherwise, two concurrent requests can both observe the same token as active and each create a successor. Use a transaction, row lock, or conditional update that succeeds only if the token is still active.

Illustrative pseudocode:

```text
begin transaction

record = find token by hash and lock it

if record does not exist:
    reject request

if record is expired or revoked:
    reject request

if record.consumed_at is not null:
    record reuse event
    revoke family according to policy
    commit
    reject request

mark record consumed
create one successor in the same family
create access token
commit

return access token and successor refresh token
```

In a real implementation, make the active-token check and consume operation a single guarded state change where possible. For example, a conditional update can require `consumed_at IS NULL` and report whether exactly one row changed. If it changed no rows, another request may have won the race; handle that outcome according to your concurrency policy rather than creating another successor.

Do not log raw refresh tokens. Security events should include useful metadata such as the family or grant identifier, client identifier, timestamp, and reason, while avoiding secrets and unnecessary personal data.

## Handling client retries and concurrent requests

Many apparent reuse events are operational rather than malicious. A mobile client may retry after a timeout, a browser tab may refresh at the same time as another tab, or an intermediary may cause a request to be repeated. The server may have committed rotation even though the response never reached the client.

Practical mitigations include:

- **Single-flight refresh:** Have the client coordinate refreshes so that only one request per session is in progress. Other callers wait for its result.
- **Cross-tab coordination:** For browser applications, coordinate refresh work across tabs using an appropriate shared mechanism, while considering the security implications of where tokens are stored.
- **Careful retry policy:** Avoid blindly retrying a refresh request after an ambiguous timeout. The client may not know whether the server consumed the token.
- **Idempotent recovery, where justified:** A server can use a carefully designed idempotency mechanism to return the same rotation result for a legitimate retry. This requires securely retaining or recovering the result and binding the retry to the original request context. It adds complexity and should not accidentally let anyone holding the old token obtain the successor.
- **Bounded tolerance:** If a grace period is necessary, keep it narrow, document its limits, and monitor how often it is used.

A client should treat refresh tokens as sensitive credentials, send them only over TLS, avoid placing them in URLs, and keep them out of logs and analytics. For browser applications, evaluate storage and cross-site request protections together; cookie-based designs may require CSRF defenses, while script-accessible storage increases exposure to successful cross-site scripting.

## Choosing a defensive design

Use these criteria to select an approach:

| Consideration | Questions to ask |
| --- | --- |
| Client coordination | Can the client ensure only one refresh is in flight, including across tabs or processes? |
| Recovery needs | Can users tolerate signing in again after an ambiguous timeout or suspected replay? |
| Threat model | Is theft of a bearer token a major concern, and can the client securely use a sender-constraining key? |
| Operational complexity | Can the service reliably maintain family state, atomic updates, and security-event monitoring? |
| Session policy | What are the absolute and inactivity limits, and how quickly must revocation take effect? |
| False-positive impact | What happens to users and support teams when a reuse event revokes a session? |

For a confidential server-side client, protect client credentials and consider sender constraint where appropriate; rotation still provides useful lifecycle and replay signals. For public clients, use a design aligned with current OAuth security guidance, and do not assume a client secret embedded in an app is confidential. For browser and mobile clients, give particular attention to storage, concurrent requests, and recovery after a lost response.

## Implementation checklist

- Generate unpredictable refresh tokens with sufficient entropy.
- Store token verifiers rather than raw refresh tokens, and never expose tokens in logs.
- Track consumed, revoked, expired, and family or grant state.
- Perform consumption and successor creation atomically.
- Define whether reuse revokes one token, the entire family, or the grant, and why.
- Set absolute and, where appropriate, inactivity expiration limits.
- Coordinate client refresh requests and define safe timeout behavior.
- Treat grace periods and retry mechanisms as deliberate security tradeoffs.
- Monitor reuse events and distinguish confirmed replay from expected concurrency where possible.
- Test parallel requests, delayed responses, lost responses, revocation, and expiration paths.

## Frequently asked questions

### Does rotation stop an attacker who steals a refresh token?

Not necessarily. If the attacker uses a stolen token before the legitimate client, the attacker may receive a successor. Rotation helps expose later use of the consumed token and can limit replay, but it is not a substitute for preventing token theft, using sender constraint where suitable, or providing rapid revocation.

### Should every reuse event revoke the whole token family?

Family revocation is a common response because the server cannot confidently identify the legitimate presenter. It is not the only possible policy. Consider the impact of false positives, the quality of your signals, and whether a narrower response still protects the grant. Whatever the policy, make it explicit, test it, and alert on suspicious patterns.

### Is a grace period always safer for users?

It can improve resilience to in-flight requests and lost responses, but it also gives a previously used token a window of continued usefulness. Prefer client-side coordination first. If a grace period is needed, keep it short and define exactly how retries are handled.

### Can JWT refresh tokens be rotated?

Yes, but a signed JWT by itself does not provide the server-side state needed to know that it has been consumed. Replay detection generally requires tracking token status or grant state somewhere. Opaque tokens often make revocation and lookup simpler, but either format can be used if the surrounding design supports the required controls.

## Conclusion

Refresh token rotation is a lifecycle control: each successful use replaces a token with a successor. Reuse detection turns a later presentation of a consumed token into a signal that may indicate replay, but concurrency and network failures can produce similar symptoms. Strong implementations combine unpredictable tokens, protected storage, atomic state changes, clear family-revocation rules, appropriate expiration, and client coordination. Choose strict rotation, bounded retry tolerance, sender constraint, or a combination based on your clients, threat model, and recovery requirements.
