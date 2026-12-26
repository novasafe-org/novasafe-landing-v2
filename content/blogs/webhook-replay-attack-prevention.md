# Webhook Replay Attack Prevention

Webhooks let one service notify another when an event occurs. Because a webhook is an HTTP request, an attacker who captures a valid request may try to send it again. If the receiver treats every delivery as a new event, a replay could repeat an action such as issuing a refund, provisioning access, or changing an account setting.

Effective **webhook replay attack prevention** combines request authentication with controls against duplicate processing. A signature can prove that a request was created by a party holding the signing secret, but it does not automatically prove the request is fresh or that it has not already been processed. Developers need to account for both properties—and for legitimate retries from the sender.

This guide compares common defenses, explains their tradeoffs, and offers criteria for choosing a practical design for your API.

## What is a webhook replay attack?

A replay attack occurs when someone resends a previously valid request to make the receiver act on it again. The request may have been captured from logs, a compromised endpoint, a misconfigured proxy, or another exposed system. HTTPS helps protect traffic in transit, but it cannot prevent replay after a request has been exposed elsewhere or stop a legitimate sender from retrying a delivery.

Consider a webhook that instructs a payment service to refund a transaction. If the receiver simply verifies the request's signature and performs the refund, resending the same signed request could trigger another refund unless the payment operation itself prevents duplicates.

Replay is not the same as a forged request. A forged request lacks valid authentication; a replay may contain a valid signature copied from a real request. That distinction matters: signature verification is essential, but replay defenses must also consider freshness and repeated effects.

## Start with the sender's signature scheme

Webhook providers use different signing formats. Some sign the raw request body; others sign a combination of a timestamp, body, or delivery metadata. Follow the provider's documented algorithm exactly rather than assuming a header format or constructing your own canonical representation.

A sound verification process generally includes:

1. Read the exact raw request bytes required by the provider's scheme. Parsing and reserializing JSON can change whitespace, key order, or encoding and invalidate a signature—or lead to inconsistent verification.
2. Reconstruct the signed message exactly as documented.
3. Compute the expected MAC or signature using the configured secret or public key.
4. Compare the expected and received signature using a constant-time comparison where applicable.
5. Reject missing, malformed, or invalid signatures before performing business actions.

Keep signing secrets out of source control and logs. Support deliberate key rotation if the provider allows overlapping keys, and remove retired secrets when the rotation is complete. Authentication protects the integrity and origin of a request under the assumptions of the signature scheme; it does not establish that the event is unique.

## Defense 1: Signed timestamps and a freshness window

If the provider includes a timestamp in the signed material, validate it against the receiver's clock. Reject requests that are too old or too far in the future, using a tolerance appropriate to the provider's delivery behavior and your clock synchronization.

A freshness window limits how long a captured request can be replayed. It does **not** stop a replay that happens within the accepted window. A timestamp check is therefore a useful layer, not a replacement for duplicate detection.

Choose the window with operational behavior in mind. A very short window can reject legitimate retries after network delays, provider outages, or queue backlogs. A very long window gives a captured request more time to be reused. Check the provider's retry policy, monitor clock drift, and make the tolerance configurable rather than burying it in unrelated code.

Not every provider includes a timestamp in its signature. Do not trust an unsigned timestamp header as proof of freshness: an attacker could alter it without invalidating the signature. If the provider does not sign freshness data, rely on durable deduplication and other controls instead.

## Defense 2: Durable event or delivery deduplication

A sender may provide a stable event ID or delivery ID. Store that identifier and ensure it can be accepted only once for the relevant processing scope. The check and claim must be atomic: a separate "check, then insert" sequence can allow two concurrent copies to pass the check before either is recorded.

A database uniqueness constraint is a common way to enforce this invariant. For example, a table might have a unique key on `(provider, event_id)`. On receipt, verify the signature, attempt to claim the identifier, and treat a uniqueness conflict as a duplicate rather than repeating the business action.

The identifier's meaning matters. An **event ID** may remain the same across multiple delivery attempts for one event, while a **delivery ID** may identify a particular attempt. Confirm the provider's documented behavior. Deduplicating only by an attempt-specific identifier may not catch retries of the same event if each attempt receives a new ID.

Retention is also a design choice. Keep deduplication records at least as long as the provider can retry or as long as your business rules require protection from reprocessing. If records expire too soon, an old request may become actionable again. For high-impact actions, consider retaining an operation-level idempotency record for the lifetime of the relevant business object.

### Avoid losing events during processing

A naive implementation can claim an event ID and then crash before performing the work. A later retry may be discarded as a duplicate even though the action never completed. Conversely, performing the action first and recording the ID afterward can allow a crash to cause the action to happen twice.

Use a processing design that makes these transitions recoverable. Common options include:

- Record the event and its processing state in a durable inbox, then process pending records asynchronously with retry and monitoring.
- In one database transaction, claim the event and apply the related database changes when both are in the same transactional system.
- Use a transactional outbox or equivalent pattern when a database change must trigger work in another system.
- Give downstream operations their own idempotency key when the external service supports one.

A unique event record prevents duplicate acceptance; it does not by itself guarantee exactly-once effects across independent systems. Design for retries and observable recovery rather than assuming a distributed action can happen exactly once.

## Defense 3: Idempotent business operations

An idempotent operation produces the same intended result when applied more than once. For example, setting an account's status to `active` is naturally easier to make idempotent than applying an unbounded increment to a balance.

Where possible, make the business action idempotent independently of webhook delivery. Use a stable business key, such as a payment or order ID, and enforce the relevant invariant in the database or downstream service. A webhook event ID and a business idempotency key solve related but different problems:

- Event deduplication prevents the same event from being accepted repeatedly.
- Business idempotency prevents the same logical operation from producing repeated effects, even if it arrives through another event or processing path.

For example, a payment provider might send distinct events about the same payment. Deduplicating each event does not necessarily prevent two code paths from attempting the same refund. The refund operation should also have an appropriate business-level uniqueness rule.

## Defense 4: Nonces and replay caches

A nonce is a unique value that should be accepted only once. If the sender includes a nonce in the signed request, the receiver can store it and reject a second use. The nonce must be covered by the signature; otherwise an attacker may replace it.

A replay cache can also track a fingerprint of signed request material, such as a provider-defined delivery ID or a carefully chosen combination of timestamp and body. Cache-based controls require shared, atomic storage when the endpoint runs on multiple instances. A local in-memory cache is usually insufficient for a distributed service and disappears on restart.

Be cautious about using only a body hash as a deduplication key. Two legitimate events can have identical bodies, and providers may not promise that a body uniquely identifies an event. Prefer a documented stable event identifier. If no such identifier exists, assess the provider's guarantees and choose a fingerprint and retention policy that fit the business semantics.

## Comparing the approaches

| Approach | Main benefit | Important limitation | Best used for |
|---|---|---|---|
| Signed timestamp and freshness window | Limits the useful lifetime of an intercepted request | Replays can still succeed inside the window; requires trustworthy signed timestamps and clock handling | Reducing exposure when the provider signs timestamps |
| Durable event or delivery deduplication | Stops repeated acceptance of an identifier, including concurrent duplicates when enforced atomically | Depends on stable identifier semantics, storage, retention, and crash-safe processing | Most webhook receivers with a provider-supplied stable event ID |
| Idempotent business operation | Protects the underlying action across retries and alternate paths | Requires business-level keys and constraints; may not be simple for every operation | Payments, provisioning, inventory, and other high-impact effects |
| Signed nonce or replay cache | Rejects repeated use of a unique signed value or request fingerprint | Needs reliable shared storage and a clear uniqueness contract | Providers that supply signed nonces or systems with a well-defined request fingerprint |

These controls are complementary. A typical design verifies the signature, enforces a signed timestamp window when available, durably deduplicates by a stable event ID, and makes consequential business operations idempotent.

## A practical receiver design

A robust processing flow can look like this:

1. **Apply transport and request limits.** Require HTTPS, restrict methods and body sizes, and avoid exposing unnecessary diagnostic details in error responses.
2. **Read the raw body and verify the signature.** Follow the provider's exact signing specification. Do not process unverified payloads.
3. **Validate signed freshness data.** If the provider signs a timestamp, reject requests outside the configured tolerance. Keep clocks synchronized and account for documented retries.
4. **Validate the event shape.** Check required fields, expected event types, and values before they reach business logic. Authentication does not make every payload appropriate for every operation.
5. **Atomically record or claim the stable event ID.** Enforce uniqueness in durable shared storage. Do not rely on a process-local cache for a multi-instance service.
6. **Acknowledge according to the provider's protocol.** If processing is asynchronous, persist the event before returning a success response. Return a retryable failure when you have not durably accepted the event and want the sender to retry.
7. **Process with recovery and idempotency.** Track state, retry transient failures, alert on stuck work, and pass stable idempotency keys to downstream services when available.
8. **Log safely.** Record useful identifiers and outcomes, but avoid logging secrets, full authorization headers, or sensitive payload fields unnecessarily.

The exact HTTP status and acknowledgment behavior should match the provider's delivery contract. Returning success before durable acceptance can lose work; returning failure after successfully recording an event can cause retries, which your deduplication design should handle.

## Choosing the right defensive design

Use these criteria when selecting controls:

- **What identifiers does the provider guarantee?** Confirm whether an event or delivery ID stays stable across retries and whether it is covered by the signature.
- **How long can deliveries be retried?** Set timestamp tolerance and deduplication retention with the documented retry window and your own recovery needs in mind.
- **What happens if the action runs twice?** The more costly or irreversible the effect, the more important business-level idempotency and transactional safeguards become.
- **How does the receiver scale?** Multiple workers need shared storage and atomic claims. A local cache cannot coordinate independent instances.
- **Can processing be asynchronous?** A durable inbox can separate prompt acknowledgment from slower business work, but it requires monitoring and replayable recovery procedures.
- **What are the provider's signing details?** Verify raw-body requirements, signed fields, key rotation behavior, and timestamp semantics from the provider's documentation.
- **What is the failure and recovery plan?** Define how operators inspect, retry, or quarantine failed events without bypassing deduplication safeguards.

For a low-impact integration with a documented stable event ID, signature verification plus a database uniqueness constraint may be a sensible baseline. For financial or access-control actions, add business-level idempotency and explicit recovery handling. A signed timestamp is valuable when supported, but should not be treated as the only replay defense.

## Common mistakes to avoid

- **Checking the signature but not duplicate delivery.** A valid signature can be replayed.
- **Trusting an unsigned timestamp.** Freshness data must be authenticated to serve as a security control.
- **Using an in-memory set as the only deduplication store.** Restarts and multiple instances can bypass it.
- **Checking then inserting without an atomic constraint.** Concurrent requests can both pass the check.
- **Dropping an event immediately after claiming its ID.** A crash can leave work unprocessed unless state and recovery are designed together.
- **Assuming retries are malicious.** Senders retry after timeouts and transient errors; duplicate handling should be safe and observable.
- **Treating event deduplication as exactly-once execution.** External side effects can fail independently of your database. Use idempotency and recovery patterns at those boundaries.

## FAQ

### Does HTTPS prevent webhook replay attacks?

HTTPS protects data in transit between the sender and receiver, but it does not prevent a valid request from being replayed after capture or exposure elsewhere. Use HTTPS alongside signature verification, freshness checks where supported, and durable duplicate handling.

### Is signature verification enough to prevent a replay?

No. A replayed request can have a valid signature because it is an unchanged copy of a genuine request. Verify signatures to authenticate requests, then separately enforce freshness and/or deduplication.

### Should I use a timestamp or an event ID?

They address different risks. A signed timestamp limits how old a request may be, while a stable event ID supports detection of repeated deliveries. When the provider supports both, using both is often appropriate. Neither replaces idempotent business operations for high-impact effects.

### How long should I keep deduplication records?

At minimum, account for the sender's retry period. Also consider your own queue delays, incident recovery needs, and the consequences of an old event being processed again. Retention should follow documented provider behavior and business requirements rather than an arbitrary short cache lifetime.

### Can I return success for a duplicate webhook?

Usually, acknowledging a confirmed duplicate as successfully handled avoids unnecessary retries, but follow the provider's delivery contract. Make sure the original event was durably accepted and that the duplicate is identified using a reliable, authenticated key.

## Conclusion

Webhook replay attack prevention is a combination of authenticated requests, freshness controls, reliable duplicate detection, and safe business semantics. Verify the provider's signature over the required bytes, validate signed timestamps when available, atomically deduplicate stable event IDs, and make consequential operations idempotent. Then design durable processing and recovery so that legitimate retries do not become lost work or repeated side effects.

The right mix depends on the provider's guarantees, your delivery architecture, and the impact of processing an event twice. Treat replay prevention as part of end-to-end API security—not as a single header check.
