# Service-to-Service API Identity

When one service calls another, the receiving API needs to know which workload is calling, whether that identity can be trusted, and what it is allowed to do. Treating that call as trusted simply because it came from an internal network leaves an important security question unanswered.

Service-to-service API identity is the set of mechanisms used to identify and authenticate workloads, then apply authorization decisions to their requests. This guide gives developers a practical workflow for reviewing that identity in an authorized environment, validating expected behavior, and prioritizing remediation.

## What service-to-service API identity means

A service identity represents a workload, such as `invoice-worker` or `orders-api`, rather than a human user. An API can use that identity to authenticate an incoming request and decide whether the caller may perform a specific action.

Keep two questions separate:

- **Authentication:** Which workload made this request, and is its identity valid?
- **Authorization:** Is that workload permitted to perform this operation on this resource?

A successful authentication is not proof that every request from the caller should be allowed. A robust design checks both.

Common ways to establish service identity include:

- **OAuth 2.0 client credentials:** A workload obtains an access token using its client identity and presents the token to an API. The API validates the token and evaluates its permissions.
- **Mutual TLS (mTLS):** The client and server authenticate using certificates. The API or an intermediary maps the verified client certificate identity to an authorization policy.
- **Platform workload identity:** A runtime or cloud platform issues or brokers a workload identity, which can be used to obtain short-lived credentials or tokens.
- **API keys:** A shared secret identifies a client in some systems. Keys are generally less expressive than workload identity tokens or certificates and require careful protection, rotation, and authorization controls.

These mechanisms can be combined. For example, mTLS may protect a connection while an access token carries application-level identity and permissions. The important requirement is that the API has a documented, enforceable way to identify the caller and make an authorization decision.

## A practical evaluation workflow

Run these checks only against systems you own or are explicitly authorized to assess. Prefer a staging environment with representative identity configuration. Use test identities, low-impact requests, and an agreed request rate. Do not try to obtain another service's credentials or bypass controls outside the approved scope.

### 1. Map the caller, credential, and decision points

Start with a simple inventory for each important service-to-service call:

| Question | Example |
|---|---|
| Which workload calls the API? | `invoice-worker` calls `billing-api` |
| How does it get credentials? | Workload identity exchanges for a short-lived access token |
| How does the API authenticate it? | Validates the token signature and claims |
| How is access authorized? | Allows the `invoice.read` permission on invoice endpoints |
| Where can the decision happen? | API gateway, application middleware, or both |

Trace the request path through gateways, proxies, service meshes, and application code. A gateway may authenticate a request while the application still needs to enforce resource-level authorization. Confirm which component is authoritative for each check and how identity information is passed between components. Do not assume a header is trustworthy just because it is named `X-Caller-Service`; verify that untrusted callers cannot set or overwrite it.

### 2. Review how credentials are issued and stored

Check how each workload obtains its credential and how long that credential remains usable. Prefer short-lived credentials and an approved workload identity mechanism over long-lived shared secrets when the environment supports them. Verify that credentials are not embedded in source code, container images, build logs, or configuration committed to version control.

Review operational controls as well:

- Can the credential be rotated or revoked without an emergency redeployment?
- Are credentials scoped to the intended environment and service?
- Is access to secret stores restricted to the workloads that need it?
- Are development, staging, and production identities separate?
- Is there a documented process for responding to suspected credential exposure?

A secret manager can reduce accidental exposure, but it does not replace authorization or safe application logging. Avoid printing tokens, private keys, or complete authorization headers during debugging.

### 3. Validate authentication behavior

For a bearer-token API, check that the receiver validates the token rather than merely decoding it. A JWT's readable claims are not proof that its signature is valid. Validation should follow the issuer's documented rules and include, as applicable:

- Signature validation against trusted keys and an explicitly permitted algorithm.
- Expected issuer (`iss`) and audience (`aud`) for this API.
- Expiration (`exp`) and not-before (`nbf`) checks, with only a justified clock-skew allowance.
- A trusted mapping from the validated subject or client identifier to a workload identity.
- Key rotation behavior, including how new signing keys become trusted and old keys are retired.

Do not accept a token merely because it is well-formed or signed by a key supplied by the token itself. For opaque tokens, use the issuer's supported validation or introspection mechanism rather than treating the token as self-describing.

For mTLS, confirm that the server validates the certificate chain to an approved trust anchor, checks validity dates, and maps an expected certificate identity to a workload. Prefer a stable identity in the certificate's subject alternative name or the platform's defined identity format over relying on an informal common-name convention. Also check what happens when a certificate is expired, untrusted, or issued for a different workload.

### 4. Check authorization, not just successful login

List the operations each caller needs and compare that list with its actual permissions. Use the narrowest practical permissions, and distinguish read, write, administrative, and destructive actions. If authorization depends on a resource, check that the caller is allowed to access that specific resource, not merely that it has a broad API-level role.

Create a small test matrix before sending requests:

| Test identity and request | Expected result |
|---|---|
| Authorized workload, permitted operation | Allowed |
| No credential or invalid credential | Rejected as unauthenticated |
| Valid identity without the required permission | Rejected as unauthorized |
| Expired or wrong-audience token | Rejected |
| Valid identity requesting another tenant's resource | Rejected, if tenant isolation applies |

HTTP status codes vary by API design, but a common convention is `401` for missing or invalid authentication and `403` for an authenticated caller that lacks permission. Confirm the service's documented behavior rather than assuming a particular code. Responses should not disclose secrets or internal validation details.

### 5. Run controlled validation requests

Use a test endpoint and test credentials approved for the assessment. Avoid putting a bearer token directly in a command that may be retained in shell history. For a short manual check in Bash, you can read a test token without echoing it and keep the response body out of the terminal:

```bash
read -rsp 'Test access token: ' ACCESS_TOKEN; echo
curl -sS -o /dev/null -w 'HTTP %{http_code}\n' \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H 'X-Request-ID: identity-review-01' \
  https://staging.example.internal/v1/invoices
unset ACCESS_TOKEN
```

Replace the host and path with an in-scope staging endpoint. This checks the response status; it does not prove that token validation is correctly implemented. Confirm the token's issuer, audience, expiry, and intended permissions through the authorized identity-provider or test tooling, and verify the API's decision in its access logs. Do not paste a production token into an online JWT decoder or a ticket.

For an approved mTLS test, use test certificate material and the correct CA bundle:

```bash
curl --cacert staging-ca.pem \
  --cert test-client.pem \
  --key test-client-key.pem \
  -sS -o /dev/null -w 'HTTP %{http_code}\n' \
  https://staging.example.internal/health
```

Keep the private key protected and remove temporary test material according to your organization's handling rules. A successful TLS handshake shows that the server accepted the connection's TLS credentials; it does not by itself prove that the application applies the right permissions to every endpoint.

Run negative tests with purpose-built invalid or insufficient test identities, not by tampering with production credentials. Verify that missing credentials, expired credentials, wrong audiences, and insufficient permissions fail safely. If the API returns success for an unauthorized test identity, stop broader testing and follow the agreed escalation process.

### 6. Review logs and identity propagation

For each test, correlate the request ID with gateway and application logs. Confirm that logs identify the authenticated workload in a consistent, useful way and record the authorization outcome. Logs should not contain bearer tokens, private keys, or other reusable credentials. Limit access to identity and request logs according to their sensitivity and retention requirements.

If a gateway forwards identity claims to an application, verify that the gateway removes any client-supplied copies of those headers and sets trusted values itself. The application should accept forwarded identity only across a protected, explicitly trusted path. Otherwise, a caller may be able to impersonate another workload by supplying a forged identity header.

## Common findings and how to remediate them

### Shared credentials used by multiple services

**Risk:** Activity cannot be reliably attributed to one workload, and compromise of one caller may expose access for others.

**Remediation:** Assign distinct identities and credentials to workloads. Scope each identity to the required API operations, then rotate shared credentials during the transition and remove the old credential after dependent callers have migrated.

### Credentials that are long-lived or poorly protected

**Risk:** A leaked credential can remain useful for an extended period, especially if it is copied into code or logs.

**Remediation:** Move secrets out of source and images, restrict retrieval to the intended workload, and adopt short-lived credentials or tokens where supported. Define and test revocation and rotation procedures.

### Authentication without meaningful authorization

**Risk:** Any authenticated service may be able to call sensitive endpoints or access resources beyond its responsibilities.

**Remediation:** Create explicit per-service permissions and enforce them at the API operation and, where required, resource level. Add negative tests to prevent future policy changes from silently broadening access.

### Trust based only on network location

**Risk:** Network segmentation can reduce exposure, but it does not establish which workload sent a request. Misconfiguration or a compromised internal host can undermine location-based assumptions.

**Remediation:** Authenticate workloads at the service boundary and apply authorization independently of network location. Keep network controls as an additional layer, not the sole identity check.

### Identity headers accepted from untrusted callers

**Risk:** A caller may claim to be a more privileged service by setting a header that downstream code trusts.

**Remediation:** Strip caller-supplied identity headers at the trust boundary. Have the trusted gateway or middleware set identity from validated credentials, and protect the path to downstream services.

## Troubleshooting failed identity checks

- **A valid token is rejected:** Check the expected audience and issuer, the token's expiry and not-before times, key rotation state, and clock synchronization. Confirm that the API trusts the correct issuer for this environment.
- **mTLS fails during connection setup:** Check certificate validity, the CA chain, server name, client certificate selection, and whether the endpoint requires a client certificate. Avoid weakening certificate verification as a workaround.
- **Authentication succeeds but the operation is denied:** Compare the caller's permissions with the endpoint's policy and check resource-level conditions, tenant boundaries, and environment-specific configuration.
- **Logs show a different identity than expected:** Follow the request through proxies and gateways. Check for header rewriting, identity mapping rules, and whether downstream services trust only the intended upstream.
- **A test result differs between environments:** Compare identity-provider configuration, trusted keys or CAs, API audiences, policy versions, and deployment settings. Do not copy production secrets into staging to make the test pass.

## Security best practices checklist

- Give every workload a distinct, attributable identity where practical.
- Use credentials with a limited lifetime and scope; protect and rotate them.
- Validate token signatures, issuer, audience, and time claims according to the issuer's rules.
- Authenticate both sides of service connections where the architecture requires it.
- Make authorization decisions using explicit least-privilege permissions.
- Enforce resource and tenant boundaries in addition to broad API roles.
- Treat internal network location as a supporting control, not an identity.
- Prevent untrusted clients from setting identity headers trusted by downstream services.
- Log identity and authorization outcomes without logging reusable credentials.
- Test both allowed and denied cases after changes to identity, gateway, or API policy.

## FAQ

### Is a service account the same as a service identity?

Not necessarily. A service account may be one representation of a workload identity, but terminology and implementation vary by platform. The important questions are whether the identity uniquely represents the intended workload, how it is authenticated, and what permissions it receives.

### Is mTLS enough to secure a service-to-service API?

Not by itself. mTLS can authenticate peers and protect a connection, but the API still needs an authorization policy that determines which operations and resources the authenticated caller may access. The system must also correctly validate certificates and map them to workload identities.

### Should every internal API use OAuth tokens?

There is no single mechanism that fits every architecture. OAuth client credentials are a common option when an API needs token-based workload identity and permissions. Other environments may use platform-issued identities, mTLS, or a combination. Choose a mechanism that can be validated consistently and operated safely in your environment.

### How can I tell whether an API validates a JWT correctly?

Use authorized test tokens with known properties, such as a wrong audience, an expired timestamp, or an untrusted signing key, and verify that the API rejects them. Review the API's validation configuration and logs as well. Decoding a JWT to read its claims does not validate its signature or establish that the API accepts it safely.

## Conclusion

A sound service-to-service API identity design makes each workload identifiable, verifies its credentials at the receiving boundary, and grants only the access required for its role. Evaluate the complete path: credential issuance and storage, authentication, authorization, identity propagation, and logging. Then validate both permitted and denied requests with approved test identities and remediate findings in order of risk. Repeating these checks as services and policies change helps keep API security grounded in observable behavior rather than assumptions.
