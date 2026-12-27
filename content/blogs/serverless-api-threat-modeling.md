# Serverless API Threat Modeling

Serverless APIs can be quick to build and easy to scale, but their security boundaries are spread across API gateways, functions, identity providers, event sources, data stores, and cloud permissions. A vulnerable function is only one possible failure point: an overly broad role, a missing authorization check, or an exposed event source can put the whole application at risk.

**Serverless API threat modeling** gives developers a structured way to find and address those risks before deployment. It is not a substitute for code review or security testing. It helps teams decide what to test, which controls matter, and how to verify that fixes work.

This guide presents a practical workflow for an authorized environment. The examples use an API Gateway, a function, and a data store, but the same approach applies to other cloud providers and serverless frameworks. Adapt commands and control names to your platform.

## What is serverless API threat modeling?

Threat modeling is the process of describing a system, identifying what could go wrong, evaluating the impact and likelihood of those threats, and choosing controls to reduce risk. For a serverless API, the model should include more than application code. It should account for cloud configuration, identities, integrations, and operational processes.

A useful model answers questions such as:

- Which clients and services can invoke each API operation or function?
- Where is authentication performed, and where is authorization enforced?
- Which identities can read, write, or administer each resource?
- What sensitive data crosses trust boundaries or appears in logs?
- How could an attacker misuse a valid account, event source, or business workflow?
- How will the team verify a control and confirm that a remediation is effective?

Threat modeling is most useful early in design, but it can also be applied to an existing service during a security review or before a significant change.

## Scope the review and get authorization

Start by defining the system and the permitted testing scope. Record the environment, API base URL, cloud account or project, regions, relevant services, and review dates. Identify which tests are allowed and which environments may be used. Get explicit approval before sending security tests to production or accessing real customer data.

Prefer a dedicated development or staging environment with test identities and synthetic data. Avoid destructive actions, uncontrolled load, and tests that could trigger real payments, notifications, or other external effects. If a control cannot be safely tested in the target environment, document the limitation and validate it through configuration review or an isolated test instead.

## A practical workflow

### 1. Inventory the API and its components

List every route, method, function, event source, data store, and external integration in scope. Include administrative and internal endpoints, not only the routes documented for public clients.

For each API operation, capture:

| Item | Example questions |
|---|---|
| Route and method | Is this a read, write, administrative, or public operation? |
| Entry point | API gateway, function URL, queue, scheduled event, or another trigger? |
| Authentication | What proves the caller's identity? Can the route be invoked without it? |
| Authorization | What decides which records or actions the caller may access? |
| Function identity | Which permissions does the function's execution role have? |
| Data and integrations | What can the function read, change, publish, or call? |
| Operational controls | Are rate limits, timeouts, alarms, and useful audit events configured? |

Use infrastructure-as-code and deployment configuration as primary evidence, then compare them with the deployed environment. Cloud consoles can help with discovery, but an undocumented manual change may mean the deployed system differs from its source configuration.

### 2. Draw the data-flow diagram

A simple diagram is enough to start. Show callers, trust boundaries, processing components, data stores, and outbound integrations. Mark where identity is established and where authorization decisions are made.

For example:

```text
Browser or mobile client
        |
        | HTTPS request with access token
        v
API gateway ---- identity provider
        |
        v
Order function ---- payment provider
        |
        v
Orders table
```

Add other triggers separately. A function might be invoked through an API gateway and also through a queue, event bus, or direct service permission. Each invocation path can have different authentication and authorization behavior. A check performed by an API gateway does not automatically protect a function that another principal can invoke directly.

For each data flow, note the data involved, its sensitivity, and whether it is stored, transformed, logged, or sent to another service. Include secrets and credentials as data assets even if they are not part of an API request.

### 3. Identify assets, trust boundaries, and security assumptions

List what needs protection: customer records, tokens, uploaded files, business transactions, secrets, and the availability and integrity of the API. Then mark boundaries where the level of trust changes, such as the public internet to the gateway, one tenant to another, the function to a database, or your cloud account to a third-party service.

Write down assumptions rather than leaving them implicit. Examples include:

- The gateway validates token signatures and expected claims.
- The function checks that the caller is allowed to access the requested object.
- Only the intended gateway or service can invoke the function.
- The function role can access only the required data and actions.
- A user-supplied URL cannot cause the function to reach restricted network services.
- Logs do not contain access tokens, passwords, or unnecessary personal data.

Treat each assumption as something to verify. Authentication confirms an identity; it does not by itself establish that the identity may perform a particular action on a particular resource.

### 4. Identify threats systematically

Use a prompt set such as STRIDE—spoofing, tampering, repudiation, information disclosure, denial of service, and elevation of privilege—to help find threats. It is a brainstorming aid, not a checklist that guarantees coverage. Consider both cloud configuration and application behavior.

| Threat area | Example for a serverless API | Questions to investigate |
|---|---|---|
| Identity and access | A token is accepted for the wrong audience, or an authenticated user accesses another user's object | Are issuer, audience, expiry, and other required claims checked? Is object-level authorization enforced? |
| Function invocation | An unintended principal can invoke a function directly | Which principals have invoke permissions? Are all event sources expected? |
| Excessive permissions | A function role can list or modify more resources than its feature needs | Are actions and resource scopes limited to the required operations? |
| Input handling | Untrusted input reaches a query, template, command, or downstream service without safe handling | Are inputs validated by type, size, and allowed values? Are parameterized interfaces used? |
| Data exposure | Sensitive values appear in errors, responses, traces, or logs | Are responses and logs minimized? Are secrets redacted? |
| SSRF and outbound access | A user-controlled URL leads the function to an unintended destination | Is the destination constrained? Are cloud metadata and internal services protected by platform controls? |
| Replay and workflow abuse | A valid request is repeated or steps are performed out of order | Are operations idempotent where appropriate? Are state transitions validated? |
| Resource exhaustion | Large payloads or repeated expensive requests consume concurrency or downstream capacity | Are payload limits, throttles, timeouts, and service quotas appropriate? |
| Event and queue handling | An untrusted or malformed event reaches a consumer, or retries cause duplicate effects | Are event sources restricted, messages validated, and retries or dead-letter handling understood? |

Threats depend on the application. A public read-only endpoint, a payment workflow, and an internal queue consumer have different risks. Focus on realistic abuse paths and the impact if a control fails.

### 5. Prioritize and record findings

Create a threat register so each concern has an owner and a way to verify it. A lightweight entry can include:

| Field | Example |
|---|---|
| Threat | A signed-in user can retrieve another user's order by changing the identifier |
| Asset and boundary | Order records; client-to-function boundary |
| Preconditions | Attacker has a valid account and can submit an order identifier |
| Impact | Unauthorized disclosure of another user's order |
| Existing controls | Token validation at the gateway |
| Gap | Function checks authentication but not record ownership |
| Remediation | Enforce ownership or an authorized role in the data-access path |
| Validation | Use two test accounts and verify cross-account access is denied |
| Owner and status | Assigned developer; open until retest passes |

Prioritize based on impact, exposure, exploitability, and the strength of existing controls. Do not treat a numeric score as a substitute for context. A weakness on an internet-facing route that exposes sensitive records may deserve attention before a similar issue on a tightly restricted internal path.

## Validate controls in an authorized environment

Validation should test the control that addresses the threat, not just whether the endpoint returns a response. Use test accounts with known roles and synthetic records. Keep a record of the environment, test identity, request, expected result, actual result, and relevant logs or configuration evidence.

### Review deployed configuration

Use your cloud provider's read-only configuration tools and infrastructure-as-code review to confirm that the deployed system matches the intended design. Check, at minimum:

- Routes have the expected authentication and authorization settings.
- Functions are reachable only through intended invocation paths.
- Execution roles are limited to necessary actions and resources.
- Data stores and object storage have the intended access controls.
- Secrets are stored and accessed through an approved secret-management mechanism.
- Timeouts, payload limits, throttles, and retry behavior match the service's risk and workload.
- Logs and traces are enabled where needed without recording credentials or unnecessary sensitive data.

For AWS environments, commands such as the following can help inspect a role's effective permissions. Replace the placeholders with values from an authorized account, and review the output in context; simulation is not a complete substitute for inspecting resource policies and deployed behavior.

```bash
aws iam simulate-principal-policy \
  --policy-source-arn "$ROLE_ARN" \
  --action-names dynamodb:GetItem dynamodb:PutItem \
  --resource-arns "$TABLE_ARN"
```

The relevant services and commands differ by provider. Check both identity policies and resource-based policies where the platform supports them.

### Test authentication and object-level authorization

Use a small test matrix: no credentials, an invalid or expired token, a valid token for the wrong audience or role, and valid tokens for two separate test users. Verify that each request gets the expected result. A gateway returning an authorization error is useful evidence, but also check that direct invocation paths cannot bypass that gateway.

For a controlled API test, set the base URL and use a synthetic order identifier:

```bash
curl -i "$API_BASE_URL/orders/$TEST_ORDER_ID" \
  -H "Authorization: Bearer $TEST_ACCESS_TOKEN"
```

Then repeat with a second test account and an order belonging only to the first account. The second account should not receive the first user's data. Depending on the API's design, a denial may be represented as `403` or as `404` to avoid confirming that a resource exists; the important requirement is that unauthorized data is not returned.

Do not place real tokens in shared shell history, screenshots, tickets, or logs. Use short-lived test credentials and remove or revoke them when the review is complete.

### Check input validation and error handling

For each operation, test expected input, missing fields, unexpected types, boundary lengths, and invalid identifiers using harmless synthetic values. Confirm that the function rejects malformed input and that errors do not disclose stack traces, secrets, internal resource names, or sensitive records.

For endpoints that accept URLs, file names, filters, or sort fields, test only the documented safe cases in the authorized environment. Confirm that the server constrains values to the intended set rather than trusting client-side validation. If the function makes outbound requests, verify its destination restrictions through code and configuration review; do not probe internal or third-party systems without explicit authorization.

### Check invocation paths and permissions

List every principal and service allowed to invoke each function. Confirm that API gateway authorization is not being mistaken for function-level protection when other triggers exist. Review permissions for queues, schedules, event buses, and direct service integrations. For each function role, trace permissions to the feature that requires them and remove unnecessary access.

A least-privilege review should consider both the allowed action and the resource scope. A role that needs to read one table may not need permission to scan every table or administer the database. Validate proposed policy changes in a non-production environment and include necessary dependent actions so the feature continues to work without broad wildcard access.

### Check operational protections

Review payload size limits, request throttling, function timeouts, concurrency controls, retry settings, and downstream service quotas. Confirm that alarms or logs can help the team notice failures and suspicious patterns. These controls should fit expected traffic and business requirements; overly aggressive limits can cause outages, while absent limits can make resource exhaustion easier.

For asynchronous flows, verify what happens when a message is malformed, processed more than once, or fails repeatedly. Where a business action must not be duplicated, use an appropriate idempotency strategy and test repeated delivery with synthetic events.

## Remediate and verify fixes

Turn each accepted finding into a specific change with an owner, due date, and retest criteria. Common remediations include:

- **Enforce authorization at the resource operation.** Derive the caller identity from validated credentials and check ownership or role permissions before returning or changing a record. Do not rely on a client-supplied user ID as proof of ownership.
- **Narrow function permissions.** Grant only the actions and resource scopes needed for that function. Separate roles for functions with different responsibilities when that reduces unnecessary access.
- **Restrict invocation.** Allow only intended gateways and services to invoke a function, and review alternate triggers and resource policies.
- **Validate inputs on the server.** Apply schema, type, size, and allowed-value checks before processing. Use parameterized data-access methods and safe output encoding where applicable.
- **Protect sensitive data.** Minimize data returned and logged, keep secrets out of source code, and limit access to secret values.
- **Constrain outbound requests.** Avoid accepting arbitrary destinations. Apply destination allowlists and platform network controls suitable to the architecture.
- **Limit abuse and failure impact.** Set sensible request limits, timeouts, retry behavior, and monitoring for the service's workload.

After a change, rerun the original failing test and the relevant positive tests. Confirm that legitimate users can still complete the workflow, unauthorized users remain blocked, and logs do not reveal sensitive data. Review the deployed configuration as well as the source change: a correct code fix can be undermined by an unintended route or permission.

Track residual risk when a threat cannot be fully eliminated. Record why the risk is accepted, who approved it, what compensating controls exist, and when it will be reviewed again.

## Common pitfalls

- **Modeling only the function code:** Gateway settings, invocation policies, identity configuration, queues, and data-store policies can all change the attack surface.
- **Treating authentication as authorization:** A valid user may still be unauthorized to access a particular record or perform a particular action.
- **Assuming one entry point:** A function may have multiple triggers, each with a different trust boundary.
- **Testing only with an administrator account:** Use least-privileged and cross-tenant test identities to expose authorization gaps.
- **Making broad fixes without retesting:** A restrictive policy can break a feature; a code change can leave another path unprotected.
- **Treating a threat model as a one-time document:** Revisit it when routes, roles, data flows, event sources, or business workflows change.

## FAQ

### When should developers threat model a serverless API?

Do it during design, before adding a new event source or sensitive data flow, and when material changes affect identity, permissions, routes, or integrations. An existing API can also be modeled as part of a security review.

### Is API gateway authentication enough?

Not necessarily. Authentication establishes who the caller is, while authorization determines what that caller may do. The application must enforce the appropriate resource- and action-level rules. Also check whether a function has invocation paths that bypass the gateway.

### Do serverless functions need separate execution roles?

Roles should provide only the permissions each function needs. Separate roles can make least privilege easier when functions have different responsibilities, though the design should remain maintainable and fit the platform's access-control model.

### How often should a threat model be updated?

Update it when a change alters the architecture, trust boundaries, data sensitivity, permissions, or invocation paths. A regular review can also identify drift between the documented design and deployed configuration.

## Conclusion

Effective serverless API threat modeling connects architecture to verifiable controls. Inventory routes and triggers, map data flows and trust boundaries, identify realistic threats, record and prioritize gaps, then validate remediations with authorized tests and configuration review. Repeating that cycle as the service evolves helps developers make API security an ongoing part of delivery rather than a last-minute checklist.
