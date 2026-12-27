# Third-Party API Risk Assessment

Third-party APIs can save development time and add valuable capabilities, but each integration also creates a dependency outside your direct control. A vendor outage, compromised credential, overly broad permission, or unexpected response can affect your application and its users.

A useful third-party API risk assessment focuses on the specific integration—not just the vendor’s general reputation. Identify what your application sends and receives, what could go wrong, and which safeguards are appropriate for the data and business function involved. This guide gives developers a practical way to do that before launch and as an integration changes over time.

## What a third-party API risk assessment covers

A third-party API risk assessment evaluates the security and operational risks of a particular API integration. It should consider the vendor, the API’s design and behavior, and how your application uses it.

The assessment usually covers:

- **Data:** What information crosses the boundary, and how sensitive is it?
- **Access:** How are credentials issued, stored, scoped, rotated, and revoked?
- **Behavior:** How does the API handle errors, rate limits, retries, and unexpected responses?
- **Availability:** What happens to your application if the service is slow or unavailable?
- **Change:** How will you detect and handle API, permission, or vendor changes?
- **Response:** How will you investigate an incident involving the integration?

This is not a guarantee that an integration is safe. It is a repeatable way to make informed decisions, document assumptions, and reduce preventable exposure.

## A practical assessment workflow

### 1. Define the integration and its purpose

Record the business or product function the API supports. Be specific about which endpoints, features, and environments you plan to use. “We use Vendor A” is less actionable than “Our production service calls the payments API to create a transaction and retrieve its status.”

Document:

- The service or component making the calls
- The vendor, API version, base URL, and endpoints in use
- Whether calls are synchronous, asynchronous, or triggered by webhooks
- The environments involved, such as development, staging, and production
- An internal owner and a vendor support or security contact, if available

This scope helps prevent an assessment from overlooking an additional endpoint or data flow added later.

### 2. Map data flows and classify the data

List the data sent to and received from the API. Include request parameters, headers, response bodies, files, and webhook payloads. Note whether data is stored, cached, forwarded to another service, or included in logs.

For each data element, ask:

- Is it public, internal, confidential, personal, financial, or otherwise sensitive?
- Is the data necessary for the API’s function?
- Can it be minimized, tokenized, or replaced with a reference ID?
- Where might copies persist, including vendor logs, application logs, queues, and backups?
- Are there retention, deletion, or geographic requirements your organization must evaluate?

Do not send sensitive information just because an endpoint accepts it. Minimize fields and avoid including secrets or personal data in URLs, which may be captured by infrastructure logs.

### 3. Review identity, authentication, and permissions

Identify how the integration authenticates: for example, an API key, OAuth client credentials, signed request, or mutual TLS. Review the full credential lifecycle, not only how the first secret is created.

Check that:

- Credentials are stored in an approved secrets manager or equivalent protected system, not source code or client-side bundles.
- Production and non-production credentials are separate.
- Permissions are limited to the required resources and actions.
- Tokens have an appropriate lifetime and can be rotated or revoked.
- Access to retrieve or change secrets is limited and auditable.
- Credentials are not exposed in error messages, traces, or support tickets.

For OAuth integrations, review scopes, audience, token expiration, and refresh behavior. A token that can perform every action in an account creates more exposure than one limited to the integration’s actual needs.

### 4. Examine the API and vendor’s security information

Use available documentation and vendor responses to understand how the service is operated and secured. Depending on the integration’s impact, relevant questions may include:

- How are data in transit and stored protected?
- What controls govern access to customer data?
- How are vulnerabilities and security incidents handled and communicated?
- What availability commitments or support channels apply?
- How are API versions, breaking changes, and deprecations announced?
- What data retention and deletion options are available?
- Do subprocessors or additional services receive the data?

The depth of review should match the sensitivity of the data and the consequences of failure. If information is unavailable, record the uncertainty and decide whether it calls for a safeguard, a follow-up question, or a different integration approach. Do not treat a vendor statement or document as a substitute for controls in your own application.

### 5. Test failure behavior

A successful request is only one case. Test how your application behaves when the API is slow, unavailable, rate-limited, returns an error, or responds with unexpected data.

Consider at least:

- Connection failures and timeouts
- HTTP `429` responses and `Retry-After` behavior
- Server errors such as `5xx`
- Invalid, incomplete, oversized, or malformed response bodies
- Duplicate requests and repeated webhook delivery
- Expired or revoked credentials
- Changes to response fields or API versions

Retry only when the operation is safe to repeat. A repeated read is generally less risky than repeating a payment, message send, or other state-changing action. For operations that may be repeated, use the vendor’s idempotency mechanism when available and make your own processing resilient to duplicates.

### 6. Assess impact and likelihood

Rate risks in plain language, such as low, medium, or high, and explain the reasoning. Consider both the chance of a failure and its impact. A brief rating is more useful when it records assumptions and evidence than when it presents a precise-looking number without justification.

| Risk area | Example question | Possible impact |
|---|---|---|
| Confidentiality | Could an exposed token retrieve customer records? | Unauthorized disclosure |
| Integrity | Could a duplicate or altered response change account state? | Incorrect or unauthorized transactions |
| Availability | Does the application block user actions while waiting for the API? | Degraded or unavailable functionality |
| Dependency changes | Could a breaking change or end-of-life version interrupt service? | Unexpected errors or rushed migration |
| Monitoring | Would a credential failure or unusual response be detected? | Longer time to identify and contain an issue |

Assess inherent risk first, then record the safeguards that reduce it and the remaining residual risk. Escalate decisions when the data or consequences exceed the team’s authority. Avoid treating a single score as proof that an integration is safe.

### 7. Choose proportionate safeguards

Apply controls that match the integration’s risk. A low-impact lookup may need a smaller set of controls than an API that processes sensitive records or can initiate financial actions.

Common safeguards include:

- Use a fixed, approved API hostname; do not let untrusted input choose the destination.
- Require TLS and validate certificates using standard client defaults.
- Set connection and response timeouts.
- Limit outbound network access where practical.
- Validate response structure, types, and size before using returned data.
- Keep credentials out of logs, URLs, and error responses.
- Apply rate limits and bounded retries with backoff for safe operations.
- Use idempotency controls for repeatable state-changing requests.
- Verify webhook signatures and reject stale or invalid events where the provider supports signing.
- Monitor errors, latency, unusual volume, and authentication failures without logging sensitive payloads.
- Provide a fallback or graceful degradation path for nonessential features.

### 8. Record the decision and revisit it

Keep a concise record of the integration’s purpose, data flows, endpoints, credentials and scopes, identified risks, safeguards, open questions, owner, and approval. Revisit it when the API’s permissions or data use changes, a new endpoint is added, the vendor changes its terms or architecture, an incident occurs, or the integration is otherwise materially updated.

## Common failure modes to look for

### Overly broad credentials

A shared, long-lived key with account-wide access can turn a small application vulnerability into a larger incident. Use separate credentials for each environment and integration where supported, reduce permissions, and make revocation practical.

### Trusting responses without validation

A vendor response is external input. Check the status code, content type, required fields, types, and reasonable size before passing data to business logic. Handle missing or unexpected fields safely instead of assuming every response matches the happy-path example in documentation.

### Unbounded waits and retries

Calls without timeouts can consume application resources while waiting on a dependency. Aggressive or unlimited retries can increase load during an outage, duplicate actions, or exhaust rate limits. Use bounded timeouts and retries, honor `Retry-After` when appropriate, and retry only operations that are safe to repeat.

### Treating a webhook as trusted because it came from the vendor

Webhook requests still need verification. Validate the signature using the provider’s documented method, protect signing secrets, and design handlers to tolerate duplicate or out-of-order delivery when relevant. Avoid making a privileged state change based only on an unverified payload.

### Logging sensitive data during troubleshooting

Full request and response logging can expose access tokens, personal information, or business data to people and systems that do not need it. Prefer structured logs containing request IDs, status codes, timing, and redacted identifiers. Ensure exception handling does not accidentally include headers or payloads.

### Assuming a vendor’s security controls cover your application

The provider may secure its service, but your team still controls credential storage, endpoint selection, authorization checks, response handling, and incident procedures. Treat the integration as a shared boundary with responsibilities on both sides.

## Example: a bounded API client

The following Python example demonstrates a few baseline practices for a read-only request: a fixed base URL, a secret supplied through the environment, timeouts, and bounded retries limited to safe HTTP methods. Adapt it to your HTTP library, vendor requirements, and deployment environment.

```python
import os
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

BASE_URL = 'https://api.vendor.example/v1'
API_TOKEN = os.environ['VENDOR_API_TOKEN']

retry_policy = Retry(
    total=3,
    connect=3,
    read=0,
    status=3,
    backoff_factor=0.3,
    status_forcelist=[429, 500, 502, 503, 504],
    allowed_methods=frozenset(['GET', 'HEAD']),
    respect_retry_after_header=True,
)

session = requests.Session()
session.mount('https://', HTTPAdapter(max_retries=retry_policy))

response = session.get(
    f'{BASE_URL}/status',
    headers={'Authorization': f'Bearer {API_TOKEN}'},
    timeout=(3.05, 10),
    allow_redirects=False,
)
response.raise_for_status()

content_type = response.headers.get('Content-Type', '')
if 'application/json' not in content_type.lower():
    raise ValueError('Unexpected response content type')

payload = response.json()
if not isinstance(payload, dict) or 'status' not in payload:
    raise ValueError('Unexpected response structure')
```

The retry policy deliberately excludes state-changing methods. If a write operation needs retry handling, first determine whether the vendor supports idempotency keys or another safe duplicate-prevention mechanism. Also consider limiting response size, validating each field used by the application, and ensuring exceptions are reported without exposing the token or sensitive response content.

Do not use a placeholder vendor hostname in production. Configure the real endpoint from trusted deployment configuration, and do not derive it from user-controlled input. Review your HTTP library and dependency versions, since retry options and behavior can differ across releases.

## A concise review checklist

Before release, confirm that the team can answer these questions:

- Is the integration’s purpose, owner, endpoint, and environment documented?
- Are data sent and received classified and minimized?
- Are credentials protected, scoped, separated by environment, and revocable?
- Are calls protected by TLS, timeouts, and appropriate destination controls?
- Are responses and webhooks validated before they affect application state?
- Are retries bounded and safe for the operation being retried?
- Can the application degrade safely if the API is unavailable?
- Are sensitive values excluded from logs and alerts?
- Is there a plan to monitor, investigate, and respond to integration incidents?
- Is there an owner and trigger for reassessing the integration?

## FAQ

### How often should we perform a third-party API risk assessment?

Assess the integration before production use and revisit it when its data, permissions, endpoints, vendor, or business impact changes. Periodic review can also help catch changes that were not otherwise routed through the development team.

### Does using OAuth make an API integration secure?

No. OAuth is an authorization framework, not a complete security assessment. Review scopes, token handling, storage, expiration, revocation, and how your application enforces authorization. The API client still needs safe networking, response validation, logging, and failure handling.

### What should we do if the vendor does not provide enough security information?

Document what is unknown and ask focused questions about the data and controls relevant to your use case. Reduce the data shared, limit permissions, and consider operational safeguards. If the unresolved uncertainty is unacceptable for the data or impact involved, delay the integration or evaluate an alternative.

### Should we retry a failed third-party API request?

Only when retrying is appropriate for that operation. Use bounded retries for transient failures, respect provider guidance such as `Retry-After`, and avoid retrying state-changing requests unless duplicate effects are prevented through idempotency or an equivalent mechanism.

## Conclusion

A useful third-party API risk assessment starts with the actual integration: its purpose, data flows, permissions, and failure behavior. Developers can reduce common risks by minimizing data, protecting narrowly scoped credentials, validating external responses, bounding timeouts and retries, and planning for outages and incidents. Document the remaining uncertainty, assign an owner, and revisit the assessment as the integration evolves.
