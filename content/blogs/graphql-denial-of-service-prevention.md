# GraphQL Denial-of-Service Prevention

GraphQL gives clients flexibility to request exactly the data they need. That flexibility can also let a client submit operations that are much more expensive to execute than a typical REST request. A deeply nested query, a large list, or many repeated fields can consume excessive CPU, memory, database connections, or downstream service capacity—even when the request is syntactically valid.

Effective **graphql denial-of-service prevention** is not a single setting. It combines controls that limit how much work an operation can request with safeguards that constrain how much work the server actually performs. The right design depends on the shape of your schema, the costs of your resolvers, and whether your API serves trusted clients, public clients, or both.

## How GraphQL queries can cause denial of service

A GraphQL server generally parses and validates an operation, then executes its selected fields. An attacker—or simply a buggy client—can exploit the difference between a small HTTP request and a large amount of server-side work.

Common sources of excessive work include:

- **Deep nesting:** A query repeatedly traverses relationships, such as `users → posts → comments → author`.
- **Large collections:** A field returns thousands of records or accepts an unbounded `first` or `limit` argument.
- **Repeated fields and aliases:** One operation can request the same expensive field multiple times under different aliases.
- **Expensive resolver work:** A field may trigger a costly database query, a search, or a call to another service.
- **Uncontrolled batching:** An HTTP request may contain multiple operations, or a client may issue many requests concurrently.
- **Subscriptions:** A long-lived connection can consume resources over time or create high fan-out when events are delivered to many subscribers.

A query’s text length alone is not a reliable measure of its cost. A compact operation may trigger substantial work, while a longer operation may resolve cheaply from cached data.

## Start with a layered defense

A robust design places limits at several stages:

1. **At the edge:** Limit request body size, connection rates, and concurrent requests.
2. **Before execution:** Reject invalid operations and apply depth, complexity, or allowlist policies.
3. **During execution:** Enforce pagination bounds, resolver timeouts, concurrency limits, and downstream safeguards.
4. **Across clients:** Apply identity-aware rate limits and monitor usage patterns.
5. **For long-lived operations:** Limit subscription connections, event fan-out, and connection duration where appropriate.

No one control replaces the others. For example, a depth limit does not stop a shallow query from requesting a very large list, and a request-rate limit does not prevent one permitted operation from being exceptionally expensive.

## Compare the main query controls

### Depth limits

A depth limit rejects operations that nest fields beyond a configured level. It is relatively simple to implement and useful when the schema has recursive or highly connected relationships.

**Strengths:**

- Easy to explain and monitor.
- Can stop pathological recursive traversals before resolver execution.
- Adds little operational complexity compared with detailed cost analysis.

**Tradeoffs:**

- Depth is only a rough proxy for work. A shallow field can still run a costly search or return a large collection.
- A legitimate feature may need deeper traversal than a simple global limit allows.
- Depth calculations must account for fragments and the operation’s actual selection structure.

Use depth limits as a guardrail, not as your only cost control. Set the limit after reviewing normal client operations and test the behavior of fragments and recursive schema paths.

### Complexity or cost analysis

A complexity analyzer assigns a cost to fields and combines those costs across an operation. A basic model might assign a small cost to scalar fields and a higher cost to database-backed fields. List fields should account for their requested size, and nested lists may multiply work.

For example, if `users(first: n)` returns users and each user’s `posts(first: m)` returns posts, a useful estimate must account for the potential number of posts—not just count the two field names. A simplified model could estimate the work as:

`cost(users) = baseCost + n × (userCost + m × postCost)`

This is an estimate, not a guarantee of execution time. Real costs may depend on data distribution, caching, query plans, and downstream behavior.

**Strengths:**

- Better reflects the amount of requested work than depth alone.
- Can distinguish cheap fields from expensive fields.
- Provides a consistent budget that can be tuned against observed operations.

**Tradeoffs:**

- Requires accurate field weights and list multipliers.
- Can be difficult to model when resolver cost depends on data or external services.
- An inaccurate model can reject valid operations or admit costly ones.

Use complexity analysis when clients need flexible queries but the schema has meaningful differences in resolver cost. Revisit weights as the schema and backend behavior change.

### Pagination and bounded arguments

Every list-returning field should have a defensible maximum page size. Require pagination where appropriate, validate arguments server-side, and avoid treating a client-provided limit as trustworthy.

A schema might expose a connection such as:

```graphql
type Query {
  products(first: Int!, after: String): ProductConnection!
}
```

The resolver should enforce a maximum even if the client requests a larger value:

```js
const MAX_PAGE_SIZE = 100;

function boundedPageSize(requested) {
  if (!Number.isInteger(requested) || requested < 1) {
    throw new Error('first must be a positive integer');
  }
  return Math.min(requested, MAX_PAGE_SIZE);
}
```

The exact maximum should reflect query performance and product requirements. Cursor pagination can support navigation through large datasets without returning all records at once, but it still needs a page-size cap and an efficient database access pattern.

### Rate limiting and concurrency limits

Rate limiting caps how frequently a client can submit operations. Limits can be applied by IP address, API key, authenticated user, or a combination. Identity-aware limits are usually more useful than IP-only limits for authenticated APIs, while IP-based controls can still help protect unauthenticated endpoints and absorb abusive traffic.

A request count treats every operation equally. For GraphQL, consider combining request limits with complexity budgets, so a client making a few expensive requests is not treated the same as one making a few inexpensive requests. Also limit concurrent work: a client that stays under a request-per-minute threshold can still create a burst of simultaneous expensive operations.

Rate limiting is a traffic control, not a query-safety guarantee. It should complement operation-level limits and infrastructure protections.

### Persisted or allowlisted operations

With persisted operations, clients send an identifier for a previously registered query rather than arbitrary query text. An allowlist can restrict production clients to reviewed operations, reducing the server’s exposure to unexpected query shapes.

**Strengths:**

- Makes the set of accepted operations more predictable.
- Supports review and testing of known client queries.
- Can reduce repeated parsing and validation work when implemented with appropriate caching.

**Tradeoffs:**

- Less convenient for exploratory clients and dynamic query use cases.
- Requires a process to register, deploy, and version operations.
- Does not make an approved operation harmless; its variables still need validation and bounds.

Persisted operations are a strong choice for first-party applications with controlled releases. For public or developer-facing APIs, combine them with query limits rather than assuming they eliminate the need for other defenses.

## Protect each layer of execution

### Validate before resolvers run

Reject malformed operations, invalid arguments, and operations that exceed configured limits before starting expensive resolver work. Apply limits after the server has enough information to understand the operation, including fragments and aliases. Verify that the GraphQL server or middleware you use applies the controls at the stage you expect.

### Make resolver work bounded

Resolvers should enforce input limits themselves. Use database query limits, indexes, timeouts, and cancellation where supported. Avoid fetching an unbounded collection and trimming it in application memory. For downstream HTTP or database calls, set deadlines and cap concurrency so a slow dependency cannot tie up resources indefinitely.

A query complexity budget estimates possible work; resolver-level limits constrain actual work. Both matter.

### Treat batching and aliases as part of the threat model

Some GraphQL deployments accept multiple operations in one HTTP request, and a single operation can select the same field repeatedly with aliases. These patterns may increase work while reducing the number of HTTP requests counted by a basic rate limiter.

If your server supports request batching, set a batch-size limit or disable batching if your clients do not need it. Ensure complexity analysis accounts for repeated selections and aliases. Monitor actual resolver activity rather than assuming one HTTP request equals one unit of work.

### Apply authorization consistently

Authorization checks should apply to every relevant field and object, not only to the root query. Excessive data access can create security and availability risks at the same time. Avoid allowing a client to use nested relationships to reach records it could not access directly, and ensure authorization logic itself does not trigger unbounded backend work.

### Protect subscriptions separately

Subscriptions have different resource patterns from short-lived queries. Set limits for concurrent connections and subscriptions per identity, validate subscription arguments, and control how events are distributed. Consider idle connection handling, reconnect behavior, and backpressure so slow consumers do not cause unbounded buffering. A query cost limit alone does not manage the lifetime cost of a subscription.

## Choosing a defensive design

Use the following criteria to choose and combine controls:

| API situation | Practical starting point | Important limitation |
|---|---|---|
| Small schema with predictable clients | Bounded pagination, request limits, and a conservative depth limit | Depth does not estimate resolver cost |
| Flexible client queries over varied fields | Complexity analysis, bounded pagination, and identity-aware rate limits | Cost weights need ongoing calibration |
| First-party application with controlled deployments | Persisted operations plus variable validation and runtime limits | Approved queries can still be expensive at large argument values |
| Public API with unknown clients | Request-size limits, query cost controls, pagination caps, rate limits, and monitoring | No single threshold prevents every abuse pattern |
| Subscription-heavy API | Connection and subscription quotas, backpressure, and event fan-out controls | Query limits do not bound long-lived work |

Start with controls that are easy to verify: cap request size, bound list arguments, set rate and concurrency limits, and measure resolver behavior. Add complexity analysis or an operation allowlist when the API’s flexibility or risk profile warrants it. Avoid choosing thresholds solely by guesswork; test representative operations and review production telemetry.

## Practical rollout checklist

1. **Inventory expensive fields.** Identify resolvers that scan large datasets, call external services, or perform substantial computation.
2. **Bound list inputs.** Require pagination where appropriate and enforce server-side maximums.
3. **Set edge limits.** Configure request body size, connection, and request-rate controls at the gateway or server.
4. **Add operation controls.** Choose depth limits, complexity budgets, persisted operations, or a combination based on client needs.
5. **Limit concurrency and duration.** Use timeouts and caps for resolver and downstream work.
6. **Test adversarial shapes.** Include deep nesting, large page arguments, aliases, fragments, repeated fields, and batched requests if supported.
7. **Observe outcomes.** Track rejected operations, execution duration, resolver or downstream latency, and resource use. Avoid logging sensitive query variables unnecessarily.
8. **Tune carefully.** Use real client traffic and staged testing to reduce false positives without removing meaningful protections.

When a legitimate query is rejected, inspect which control triggered and which resolver costs dominate. Prefer narrowing the operation, adding pagination, or improving the resolver over broadly raising every limit. If a limit must change, test the new threshold against worst-case data and concurrent traffic.

## Common mistakes to avoid

- **Relying on depth limits alone:** Shallow requests can still return large lists or call expensive resolvers.
- **Trusting client-supplied limits:** Always validate and cap arguments on the server.
- **Counting only HTTP requests:** Batching and aliases can make one request represent substantial work.
- **Treating persisted queries as a complete defense:** Variables and backend conditions can still make an approved operation expensive.
- **Applying a global limit without testing:** One threshold may block legitimate workflows or fail to constrain costly fields.
- **Ignoring operational visibility:** Without metrics for rejected and expensive operations, tuning becomes guesswork.

## FAQ

### Is a GraphQL depth limit enough to prevent denial of service?

No. It can block deeply nested operations, but it does not measure list size, resolver expense, repeated fields, or downstream work. Pair it with bounded pagination, rate and concurrency limits, and—when appropriate—complexity analysis or persisted operations.

### Should I disable GraphQL introspection in production?

Introspection settings are an API exposure decision, not a substitute for resource controls. Disabling it may be appropriate for some deployments, but it does not prevent costly operations that clients already know how to submit. Choose the policy based on your documentation and client needs, and keep execution safeguards in place either way.

### How do I set a query complexity limit?

Begin by assigning costs to fields based on their typical backend work, then make list-field cost depend on validated page-size arguments. Test representative and worst-case operations, including nested lists and aliases. Compare estimates with observed execution and resource use, then tune the model as your schema changes.

### Are persisted queries safer than arbitrary GraphQL queries?

They restrict which operations clients can submit when the server enforces an allowlist. This improves predictability, but an allowed operation may still be expensive for certain variables or data conditions. Retain argument validation, runtime limits, and monitoring.

### What should I monitor to detect abusive or unexpectedly expensive operations?

Track request and operation rates by appropriate client identity, rejected operations and their reasons, execution duration, resolver or downstream latency, concurrency, and resource use. Be careful with logs: query variables can contain sensitive data, so collect only what your security and debugging needs justify.

## Conclusion

GraphQL denial-of-service prevention is about controlling both the work a client can request and the work the server actually performs. Depth limits, complexity analysis, pagination, rate limiting, persisted operations, and resolver safeguards each address different failure modes. Combine them according to your schema and client model, test adversarial query shapes, and use production measurements to tune the design. That layered approach supports flexible APIs without treating every valid query as a safe one.
