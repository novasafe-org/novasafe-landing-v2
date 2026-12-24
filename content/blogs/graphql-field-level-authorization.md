# GraphQL Field-Level Authorization

GraphQL lets clients request specific fields, which makes it flexible for product teams—and easy to overlook where sensitive data is exposed. A query might return a user’s public profile and, in the same response, a private email address or an internal account field. If access checks happen only at the API entry point or on the parent object, those fields may be available to callers who should not see them.

**GraphQL field-level authorization** means enforcing access rules for the particular fields and actions a request touches. It complements authentication, object-level checks, and tenant isolation; it does not replace them. This guide explains how to assess field-level controls, recognize common failure modes, and add proportionate safeguards.

## What field-level authorization protects

Authentication establishes who is making a request. Authorization decides what that identity may do. In a GraphQL API, authorization can be needed at several layers:

- **Operation level:** May this identity call this query or mutation?
- **Object level:** May this identity access this specific user, document, or account?
- **Field level:** May this identity read or change this particular property on that object?
- **Relationship level:** May this identity access a related record through this particular path?

Consider a `User` object with a public display name and a private email address. A signed-in user may be allowed to view another user’s display name but not their email. Checking only that the caller is authenticated—or that the `User` object exists—does not answer whether the caller can read `email`.

Field-level controls are especially relevant for personal information, financial data, internal flags, administrative fields, and fields with different access rules across roles or tenants. They also apply to mutations: permission to update an object does not necessarily mean permission to change every field on it.

## How GraphQL field resolution affects authorization

GraphQL executes a selection set by resolving the requested fields. In common server implementations, an explicit field resolver can apply a policy before returning a value. If no resolver is provided, a default resolver may return a matching property from the parent object. That means a sensitive property included in a broadly fetched parent object can be exposed unless the schema or data-access design prevents it.

For example, a query might request:

```graphql
query {
  user(id: "u-123") {
    displayName
    email
    salary
  }
}
```

The server must make an access decision for each protected value, not assume that access to `user(id: ...)` grants access to every field on that user.

A GraphQL directive such as `@requiresRole` can make policy intent visible in a schema, but a directive is not enforcement by itself. The server must implement it consistently, and the policy still needs to account for object ownership, tenant boundaries, and contextual rules where applicable.

## Common field-level authorization failure modes

### Checking only whether the caller is signed in

A resolver that checks for any authenticated user may still expose data to the wrong user. Authentication is not a substitute for a permission check.

### Authorizing the parent but not sensitive fields

A caller may be allowed to read a profile while being denied access to its private fields. Returning an object with sensitive properties and relying on default field resolution can bypass the intended distinction.

### Protecting queries but not mutations

A field can be hidden or restricted on reads while its corresponding mutation remains writable. For example, a user might not be allowed to read an `isAdmin` field but could still attempt to change it through an update mutation.

### Relying on the client to hide fields

Removing a field from a user interface does not prevent a client from requesting it directly. Authorization must be enforced on the server for every request path.

### Applying inconsistent checks across schema paths

The same record may be reachable through multiple queries, nested relationships, aliases, or mutation payloads. If policy is implemented in only one resolver, another path may return the same protected data without the check.

### Treating role checks as sufficient for every rule

Roles can be useful, but many decisions also depend on ownership, tenant membership, record state, or a relationship between the caller and the object. A role-only check can be too broad.

## A practical assessment approach

Use a repeatable review process rather than relying on a schema scan alone. The schema helps identify what can be requested; resolver, service, and data-access behavior determine whether access is actually enforced.

### 1. Inventory sensitive fields and operations

Review the schema and identify fields and mutations that expose or change sensitive data. Include nested fields, connection edges, mutation inputs, and fields returned in mutation payloads. Record the expected policy for each field: which identities may read or write it, and under what object or tenant conditions.

A small policy table can make gaps visible:

| Field or action | Example policy |
| --- | --- |
| `User.displayName` | Visible to callers who can access the profile |
| `User.email` | Visible to the owner and designated support roles |
| `User.salary` | Visible only to authorized payroll staff for their organization |
| `updateUser.email` | Owner may update their own email, subject to validation |
| `updateUser.isAdmin` | Not writable through the general user-update operation |

Adapt the policies to your application. The important step is to state them explicitly rather than infer them from UI behavior.

### 2. Trace each field to its data source

For each sensitive field, follow the path from the GraphQL schema through the resolver and any service or repository layer. Ask:

- Is there an explicit authorization decision before the value is returned or changed?
- Does the decision include the relevant user, object, and tenant context?
- Can a default resolver expose a property fetched for another purpose?
- Can another query, nested relationship, or mutation return the same data?
- Does a batch loader apply the same access constraints to every loaded object?

### 3. Test with contrasting identities

Exercise the same operation as an anonymous caller, an ordinary signed-in user, the resource owner, another user, and a privileged role. Where applicable, repeat the checks across tenant boundaries. Test both allowed and denied cases, including requests that mix public and protected fields.

For example, verify whether a non-owner can request `displayName` while being denied `email`, and whether a user from one tenant can retrieve a related record belonging to another tenant.

### 4. Check every access path

Try direct object queries, nested fields, aliases, fragments, and mutation responses. Aliases do not bypass a correctly enforced resolver, but they are useful in tests because they can request the same field through multiple paths in one operation. Also review subscriptions and custom scalar or computed fields if they expose protected data.

### 5. Review denial behavior and logs

Confirm that denied requests do not return the protected value through partial results, alternate response fields, or error details. Ensure authorization failures can be investigated without logging secrets, tokens, or unnecessary personal data. Keep client-facing errors consistent with your information-disclosure policy.

## Implementing field-level checks in a resolver

The following example uses JavaScript-style resolver maps. It illustrates the control point; adapt the APIs and error handling to your GraphQL server and application.

```js
const resolvers = {
  Query: {
    user: async (_parent, { id }, context) => {
      // Authentication may be required to access user profiles.
      if (!context.user) {
        throw new Error("Not authenticated");
      }

      // This lookup should also enforce any applicable tenant boundary.
      return context.dataSources.users.findVisibleProfile({
        id,
        viewer: context.user,
      });
    },
  },

  User: {
    email: async (user, _args, context) => {
      const allowed = await context.authorization.canReadUserEmail({
        viewer: context.user,
        user,
      });

      if (!allowed) {
        return null;
      }

      return user.email;
    },

    salary: async (user, _args, context) => {
      const allowed = await context.authorization.canReadSalary({
        viewer: context.user,
        user,
      });

      if (!allowed) {
        return null;
      }

      return user.salary;
    },
  },
};
```

This example makes the sensitive-field decision explicit and keeps the policy call separate from the resolver’s mechanics. In a real application, decide whether denial should return `null` or produce an authorization error. The right choice depends on the schema contract and information-disclosure requirements. A non-null field cannot simply resolve to `null` without affecting the response: GraphQL propagates null through non-null fields up to the nearest nullable parent, so schema nullability should reflect the behavior you intend.

Also ensure the parent object passed to these resolvers contains the data they need without exposing it through another unprotected path. A field resolver is useful only if all ways of reading the field pass through the policy.

## Keep mutation authorization field-aware

For writes, avoid passing client-provided input directly into a persistence operation. Allowlist writable fields, validate values, and authorize each sensitive change in context. For example:

```js
const resolvers = {
  Mutation: {
    updateUser: async (_parent, { id, input }, context) => {
      if (!context.user) {
        throw new Error("Not authenticated");
      }

      const user = await context.dataSources.users.findById(id);
      if (!user) {
        throw new Error("User not found");
      }

      const updates = {};

      if (input.displayName !== undefined) {
        await context.authorization.requireCanUpdateProfile({
          viewer: context.user,
          user,
        });
        updates.displayName = input.displayName;
      }

      if (input.email !== undefined) {
        await context.authorization.requireCanChangeEmail({
          viewer: context.user,
          user,
        });
        updates.email = input.email;
      }

      // Deliberately do not accept privileged fields such as isAdmin here.
      return context.dataSources.users.update(id, updates);
    },
  },
};
```

This is a simplified illustration, not a complete input-validation strategy. In production, define clear input types, validate business rules, handle concurrent changes appropriately, and ensure the returned object’s fields are also protected on reads.

## Put policy logic in reusable, testable places

Scattering slightly different checks across many resolvers makes authorization hard to maintain. Consider central policy functions or a dedicated authorization layer that accepts the viewer, action, and resource. Keep checks close enough to the data-access boundary that alternative GraphQL paths cannot accidentally skip them.

For example, a policy function might express a relationship-based rule:

```js
async function canReadUserEmail({ viewer, user }) {
  if (!viewer) return false;
  if (viewer.id === user.id) return true;
  if (viewer.role === "support") {
    return viewer.organizationId === user.organizationId;
  }
  return false;
}
```

Treat this as an example of policy structure, not a universal role model. Check tenant and organizational scope explicitly where it applies. Avoid assuming that a privileged role in one organization grants access in another.

## Use directives carefully

Schema directives can document or implement repeated authorization patterns. For example, a schema might declare a directive and annotate a field:

```graphql
directive @requiresRole(role: String!) on FIELD_DEFINITION

type User {
  displayName: String!
  email: String @requiresRole(role: "support")
}
```

The annotation has no protective effect unless server code interprets it and applies the policy on every relevant execution path. A simple role directive may also be too limited for rules that depend on ownership, tenant, object state, or other context. Use directives as an implementation aid, not as proof that a field is protected.

## Testing and operational safeguards

Authorization tests should be part of routine schema and resolver changes. Build a matrix of identities, objects, actions, and expected outcomes. Include tests for:

- Allowed and denied field reads for the same parent object.
- Attempts to access another user’s or tenant’s protected data.
- Sensitive fields requested through nested selections and fragments.
- Mutations that change both permitted and forbidden fields.
- Batch-loaded records with mixed authorization outcomes.
- Nullable and non-null fields when access is denied.
- Error responses that do not reveal protected values or unnecessary details.

A useful test should assert the returned data as well as the error behavior. For example, do not stop at checking that an error exists if the response also contains the secret value in another part of the result.

Other safeguards can reduce risk but do not replace authorization:

- **Query depth, complexity, and rate limits** help control resource use; they do not decide who may read a field.
- **Schema review and introspection controls** can inform discovery, but hiding schema details is not an access-control boundary.
- **Caching** needs careful identity and tenant scoping. A correctly authorized response can still leak if a shared cache serves it to the wrong caller.
- **Logging and monitoring** can help identify suspicious access patterns, but should avoid capturing sensitive response data unnecessarily.
- **Data minimization** reduces the impact of mistakes. Do not fetch or return sensitive fields when an operation does not need them.

## Practical security best practices

1. **Define policy by action and resource.** State who can read or change each sensitive field, including ownership and tenant conditions.
2. **Enforce on the server.** Treat every client request as capable of asking for any schema field the server exposes.
3. **Use explicit controls for sensitive fields.** Do not rely on a parent-object check or default resolver to express a more restrictive field policy.
4. **Allowlist mutation inputs.** Avoid mass assignment and reject fields the operation is not intended to change.
5. **Centralize repeated decisions.** Reuse policy functions while ensuring checks remain connected to every data path.
6. **Test negative cases.** Verify that unauthorized callers cannot retrieve or modify data by changing IDs, nesting selections, or using alternate operations.
7. **Review schema and policy changes together.** Adding a field can create a new exposure even when existing resolvers remain unchanged.
8. **Choose denial semantics deliberately.** Use nulls or errors consistently with schema nullability and your disclosure policy.

## FAQ

### Is field-level authorization enough on its own?

No. It complements authentication, object-level authorization, tenant isolation, input validation, and other controls. A field check cannot compensate for an unsafe data lookup or a missing permission check on a different operation.

### Should an unauthorized field return `null` or an error?

There is no universal answer. `null` can support partial responses, while an error can make denial explicit. Consider whether the field is nullable, how non-null propagation affects the response, and whether the response could reveal that a protected value exists. Apply the chosen behavior consistently.

### Do GraphQL directives automatically secure fields?

No. A directive is metadata unless server implementation code enforces it. Confirm that directive handling covers every relevant execution path and supports the actual policy conditions, not just a simplified role check.

### Can hiding a field in the client or schema documentation protect it?

No. Client-side hiding is not server authorization, and limiting schema visibility does not prevent a client from making requests it can construct. Enforce access on the server whenever a protected field is read or changed.

## Conclusion

GraphQL field-level authorization is about making access decisions at the granularity of the data clients can request and change. Assess it by mapping sensitive fields and mutations, tracing their resolver and data-access paths, and testing contrasting identities across direct and nested access. Explicit, reusable policies—combined with input allowlists, tenant-aware checks, and negative tests—help prevent a valid request from becoming an unauthorized disclosure or change. Treat each schema change as an opportunity to verify that the access rules still match the data the API exposes.
