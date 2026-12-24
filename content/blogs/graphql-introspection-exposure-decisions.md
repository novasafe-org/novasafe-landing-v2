# GraphQL Introspection Exposure Decisions

GraphQL introspection helps developers and tools discover an API’s schema: its types, fields, arguments, and operations. That visibility powers documentation, IDE autocomplete, and client generation. It can also give an unauthenticated user a useful map of the API to study.

The security decision is not simply “introspection on or off.” Developers need to weigh who benefits from schema discovery, what information the schema reveals, and which controls protect the underlying operations and data. This guide explains how introspection works, what exposure means in practice, and how to choose and implement a policy.

## What GraphQL introspection reveals

A GraphQL schema defines the API’s available operations and the shape of the data clients can request. Introspection is the GraphQL mechanism for querying information about that schema. Common entry points include:

- `__schema`, which provides information about the schema’s types, directives, and root operation types.
- `__type`, which lets a client request information about a named type.
- `__typename`, which returns the name of the current object type. Clients commonly use it in ordinary queries, including for polymorphic results.

For example, this query asks for the name of the schema’s query root:

```graphql
{
  __schema {
    queryType {
      name
    }
  }
}
```

A more extensive introspection query can reveal many types and fields. GraphQL IDEs and schema-inspection tools use such queries to build documentation and provide autocomplete. Introspection describes the API’s structure; it does **not**, by itself, grant permission to read or change application data.

## Why schema exposure can matter

A visible schema can lower the effort required to understand an API. An attacker may learn about operation names, field arguments, object relationships, and features that are not obvious from a small set of observed requests. That knowledge can help them plan further testing, such as checking whether sensitive fields have appropriate authorization.

The risk depends on the API and its controls. A schema may include internal-sounding fields or sensitive business concepts, but their names alone do not prove a vulnerability. The important questions are whether an exposed operation is reachable and whether the server correctly enforces authentication, authorization, input validation, and resource limits.

Introspection exposure is therefore best understood as an information-disclosure and attack-surface decision—not as a direct data breach. Blocking schema discovery may make reconnaissance less convenient, but it does not fix access-control flaws or make an otherwise reachable operation safe.

## Decide based on audience and environment

A useful policy starts by identifying who needs schema discovery and where they need it. Consider each endpoint and environment separately rather than applying one setting everywhere.

| Context | Typical approach | Considerations |
|---|---|---|
| Local development and testing | Enable introspection for developers and tooling | Keep development endpoints and credentials separate from production. |
| Public production API | Decide whether public schema discovery is necessary | If it is not needed, disabling it can reduce casual discovery. If it is needed, protect operations independently. |
| Internal or partner API | Restrict access to the endpoint or introspection capability | Authentication and network controls should be backed by operation-level authorization. |
| Documentation and client generation | Provide an approved schema source or controlled endpoint | Keep published schemas aligned with the deployed API and intended audience. |

These are starting points, not universal rules. A public API may deliberately provide a public schema. An internal API may still be reachable from untrusted networks or compromised accounts. Base the decision on the actual audience, data sensitivity, operational needs, and existing controls.

### Ask these questions before changing the setting

1. **Who uses introspection?** Inventory IDEs, documentation systems, client generators, tests, and deployment workflows.
2. **What does the schema reveal?** Review operation names, fields, arguments, deprecations, and types for information you do not intend to publish.
3. **Where is it reachable?** Check production, staging, partner, and internal endpoints, including alternate routes and gateways.
4. **Are authorization controls independent of schema visibility?** Verify access at the resolver or service layer for every sensitive operation and object.
5. **How will you detect breakage?** Test the tools and client workflows that depend on schema discovery before enforcing a production policy.

## Defensive controls that matter more than hiding the schema

### Enforce authorization on every request path

Do not rely on a hidden field name or disabled introspection to protect data. Enforce authentication and authorization where the operation is executed. Check permissions for the requested object and action, not just for access to the GraphQL endpoint.

For example, a user who can request `account(id: ...)` should not automatically be able to retrieve every account by changing the ID. Apply object-level access checks in the resolver or in a trusted service layer, and ensure nested fields cannot bypass those checks.

### Limit expensive queries

GraphQL clients can combine fields and traverse relationships in a single request. Apply controls appropriate to your schema and workload, such as query depth or complexity limits, request timeouts, pagination requirements, and rate limits. These help manage resource consumption whether introspection is enabled or not.

### Control access to schema discovery

If only certain users or systems need introspection, use an access policy appropriate to your architecture. Options may include a separately protected schema endpoint, an authenticated development environment, or framework-supported introspection settings. Avoid assuming that a network boundary alone is sufficient; verify that the endpoint cannot be reached through another route.

### Review errors and operational data

Errors, logs, traces, and debug responses can reveal implementation details even when introspection is disabled. Avoid returning stack traces or internal configuration to untrusted clients. Log enough detail for investigation, but protect logs and avoid recording secrets or sensitive request data unnecessarily.

### Consider persisted or allowlisted operations

For some APIs, clients can send only operations that have been approved in advance. Persisted-operation or allowlisting approaches can reduce the set of requests accepted by the server, depending on how they are implemented. They are not a replacement for authorization, input validation, or resource limits, and they may not suit APIs that need arbitrary client queries.

## Implementing an introspection policy

Prefer a documented, environment-aware setting over an ad hoc check in a resolver. The exact configuration depends on your GraphQL server and version. For example, Apollo Server supports an `introspection` option; a deployment might configure it explicitly:

```js
const server = new ApolloServer({
  schema,
  introspection: process.env.GRAPHQL_INTROSPECTION === "true",
});
```

This example controls whether Apollo Server allows introspection. It does not authenticate users, authorize fields, or limit query cost. Set the environment variable deliberately for each deployment, validate it during startup, and confirm the behavior against the version and configuration you run. Other GraphQL frameworks expose different options or require validation rules or middleware.

For a policy that allows introspection only to approved users, check whether your server framework can apply the rule using request context or a separate endpoint. Test the exact behavior: a global on/off option may not provide a per-user policy. Keep ordinary uses of `__typename` working unless you have a specific reason to change them; clients often rely on it, and it is distinct from requesting the schema through `__schema` or `__type`.

## Verify the deployed behavior

Test the endpoint from the same network locations and with the same credentials available to the intended audience. A basic request can help confirm whether schema introspection is accepted:

```bash
curl -sS https://api.example.com/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"{ __schema { queryType { name } } }"}'
```

Replace the example URL with your endpoint. If the API requires authentication, include an authorized test credential using your normal secure process; do not put real secrets in shell history or shared logs. An error response does not, by itself, prove that introspection is safely blocked: it might indicate an authentication failure, a routing issue, or a malformed request. Check server logs and test both allowed and denied cases.

A practical rollout checklist:

1. Confirm which tools and clients depend on introspection.
2. Apply the chosen configuration to a staging deployment.
3. Test introspection with authorized and unauthorized requests, where relevant.
4. Run client generation, documentation, and integration tests.
5. Verify authorization and query limits independently of introspection.
6. Deploy with monitoring, and review errors or support reports for unexpected breakage.

If the policy causes problems, identify which workflow needs schema access rather than reopening it globally by default. A controlled schema source or a protected endpoint may meet that need with less exposure.

## Common mistakes

- **Treating introspection as the vulnerability.** Schema visibility may aid discovery, but weak authorization is the underlying issue when a user can access data or actions they should not.
- **Disabling `__typename` indiscriminately.** This can break clients while doing little to address schema discovery through `__schema` and `__type`.
- **Using production settings in every environment.** Developers and build systems may need schema access even when a public production endpoint does not.
- **Assuming a hidden schema is secret forever.** Schemas can be inferred from documentation, client bundles, error behavior, or observed requests.
- **Changing the setting without testing integrations.** Documentation generators, IDEs, and client workflows may depend on introspection.
- **Ignoring resource controls.** Disabling introspection does not prevent expensive application queries.

## FAQ

### Does disabling introspection secure a GraphQL API?

No. It can reduce direct schema discovery, but it does not replace authentication, object- and field-level authorization, input validation, or resource controls. Treat it as one exposure decision within a broader API security design.

### Is it safe to leave introspection enabled in production?

It can be appropriate when public schema discovery is an intentional feature. Make that decision with an understanding of what the schema reveals, and protect every operation independently. If production users do not need introspection, restricting it may reduce unnecessary exposure.

### Will disabling introspection break GraphQL clients?

It may affect tools that fetch the schema for documentation, autocomplete, or code generation. Many clients also use `__typename` in normal operations; blocking `__schema` and `__type` should not automatically require blocking `__typename`. Test your actual clients and server configuration.

### Can an attacker still learn the schema when introspection is disabled?

Possibly. Public documentation, application code, error messages, observed requests, and other sources can reveal some schema details. Disabling introspection is not a guarantee that the schema remains secret.

## Conclusion

GraphQL introspection is useful infrastructure for development and documentation, but its availability should match the API’s intended audience. Make the decision per environment and endpoint, account for real client workflows, and test the rollout. Most importantly, do not confuse reduced schema visibility with security: robust authorization, query controls, careful error handling, and monitoring remain essential whether introspection is enabled or disabled.
