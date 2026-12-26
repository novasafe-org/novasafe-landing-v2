# API BOLA Testing in Authorized Labs

Broken object-level authorization (BOLA) occurs when an API lets a caller access or change an object they are not permitted to use. The request may be authenticated and the endpoint may be available to that user, yet the API fails to check whether that specific user can perform that specific action on that specific object.

For developers, effective **API BOLA testing in authorized labs** is more than swapping one identifier for another. It means testing the authorization rules your application intends to enforce across read, update, delete, and other object-level operations—and checking that the application’s data remains safe when access is denied.

This guide compares practical testing approaches and defensive designs. Use the examples only against an application you own or have explicit permission to test, such as a local environment, a dedicated test deployment, or an approved training lab.

## What BOLA means at the API level

Consider an API with a route such as:

```text
GET /api/v1/documents/{document_id}
```

A caller may be allowed to use the documents endpoint in general. That does not mean they can read every document. The server must establish that the authenticated principal is authorized to access the document identified by `document_id`.

A common BOLA failure happens when an endpoint uses the supplied identifier to fetch a record but does not enforce that relationship:

```python
# Unsafe pattern: knowing an ID is treated as sufficient access.
document = db.documents.find_one({"id": document_id})
return serialize(document)
```

The identifier might be sequential, a UUID, or another opaque value. Making identifiers harder to guess can reduce casual discovery, but it does not replace authorization. A caller may learn an identifier from a shared link, browser history, logs, another response, or a legitimate workflow.

A safer design scopes the lookup to the caller’s permitted data or applies an explicit policy before returning the object:

```python
# Illustrative pattern: only return a document the caller may access.
document = db.documents.find_one({
    "id": document_id,
    "owner_id": current_user.id,
})
```

This example is suitable only when ownership is the complete access rule. Real applications may also support team membership, delegated access, sharing, or administrative roles; the check must reflect those rules rather than assuming every object has one owner.

### BOLA compared with related authorization issues

- **Authentication** establishes who is making a request. It does not, by itself, grant access to every object.
- **Function-level authorization** controls whether a principal can use an operation or endpoint, such as an administrative route.
- **Object-level authorization** controls whether that principal can perform an action on a particular object. Missing enforcement here is commonly called BOLA.
- **Property-level authorization** controls which fields a caller may read or change. An endpoint can correctly restrict access to a record but still expose or accept fields the caller should not control.

These checks can overlap. A secure endpoint may need to authorize the function, the object, and the requested fields independently.

## Set up a safe, useful test

Before testing, define the permitted scope and prepare isolated data. A small lab can include:

1. **Two ordinary users**, such as Alice and Bob, with separate credentials.
2. **Objects with known relationships**, such as a document owned by Bob and one owned by Alice.
3. **A documented access policy**, including whether users can share objects, whether team members can collaborate, and which actions each role may perform.
4. **A disposable environment**, or test records that can be safely changed and removed.
5. **A way to inspect outcomes**, such as application logs, database state, or test fixtures, so you can verify that a denied request did not still cause a change.

Use credentials and object identifiers issued for the lab. Avoid production data unless the engagement explicitly authorizes it and provides suitable safeguards. Keep requests within the approved hosts, routes, accounts, and rate limits.

## A practical BOLA test workflow

### 1. Establish expected behavior first

Write down the expected result for each principal, object relationship, and action. For example:

| Principal | Object relationship | Read | Update | Delete |
|---|---|---:|---:|---:|
| Alice | Owns the document | Allow | Allow, subject to field rules | Allow, if policy permits |
| Alice | No access to Bob’s document | Deny | Deny | Deny |
| Alice | Member of a team that shares the document | Allow only if policy grants it | As policy permits | Usually restricted by policy |

The last row is intentionally policy-dependent. Do not treat ownership as the only valid model if the product supports collaboration or delegated access. The expected behavior should come from the application’s requirements, not from what a test tool happens to report.

### 2. Create a baseline with the authorized owner

First confirm that the legitimate owner can perform the operation. This helps distinguish an authorization failure from a broken test setup, expired token, missing fixture, or unavailable endpoint.

For example, in a lab, create a document as Bob and retrieve it using Bob’s token. Record the response status and relevant fields. Then use Alice’s token to request that same lab document. Compare the result with the policy.

### 3. Test each operation, not just reads

For every object type, check the applicable actions:

- Read individual objects and collections.
- Update or partially update an object.
- Delete or archive an object.
- Trigger object-related actions, such as exporting, approving, or sharing.
- Access related resources through nested routes, such as `/teams/{team_id}/documents/{document_id}`.
- Use object IDs in query parameters, request bodies, and bulk-operation arrays where the API supports them.

A read check does not prove that update and delete routes enforce the same rules. Conversely, a mutation endpoint may correctly prevent a write while an export route still reveals the object.

### 4. Verify the result and the side effects

A denied response is only part of the test. Check that the response does not contain protected data and that the action did not happen despite the status code. For a denied update, read the object again as its owner or inspect lab state to confirm it was unchanged. For a denied delete, verify the object still exists and remains usable by its owner.

Applications commonly use either `403 Forbidden` or `404 Not Found` when access is denied. A `404` can avoid confirming that an inaccessible object exists, while a `403` can communicate that access was refused. Choose behavior consistently with the application’s disclosure policy. The important security property is that unauthorized data is not returned and unauthorized changes do not occur.

## Example: a controlled cross-user read test

The following example assumes a test environment with a known API base URL and two lab tokens. It creates a document as Bob, then checks whether Alice can read it. Keep tokens in environment variables or a test secret store; do not commit real credentials.

```python
import os
import requests

BASE_URL = os.environ["LAB_API_BASE_URL"].rstrip("/")
ALICE_TOKEN = os.environ["LAB_ALICE_TOKEN"]
BOB_TOKEN = os.environ["LAB_BOB_TOKEN"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_user_cannot_read_another_users_document():
    created = requests.post(
        f"{BASE_URL}/api/v1/documents",
        headers=auth(BOB_TOKEN),
        json={"title": "BOLA test fixture", "body": "Disposable lab data"},
        timeout=10,
    )
    assert created.status_code == 201, created.text
    document_id = created.json()["id"]

    response = requests.get(
        f"{BASE_URL}/api/v1/documents/{document_id}",
        headers=auth(ALICE_TOKEN),
        timeout=10,
    )

    assert response.status_code in (403, 404), response.text
    assert "BOLA test fixture" not in response.text

    # Confirm the owner can still retrieve the fixture.
    owner_response = requests.get(
        f"{BASE_URL}/api/v1/documents/{document_id}",
        headers=auth(BOB_TOKEN),
        timeout=10,
    )
    assert owner_response.status_code == 200, owner_response.text
```

Adapt the expected status codes and response checks to the lab’s documented policy. The test is intended to run against a dedicated test system, not an arbitrary public API. Add cleanup in a `finally` block or a fixture teardown if the lab does not automatically remove test records.

For an update test, create a second disposable object, attempt an unauthorized change with Alice’s credentials, then verify as Bob that the stored value did not change. For a delete test, verify that Bob can still access the object after Alice’s denied attempt. These follow-up checks catch cases where an API returns an error after performing a side effect.

## Compare BOLA testing approaches

No single testing method covers every authorization path. Combining approaches usually gives better coverage, especially when authorization rules are complex.

| Approach | Strengths | Tradeoffs | Best fit |
|---|---|---|---|
| Manual tests in an authorized lab | Lets a tester reason about roles, sharing, and unusual workflows; useful for exploring unfamiliar APIs | Time-consuming; results can be inconsistent unless documented | Early design reviews, exploratory testing, and complex policies |
| Integration or API tests | Repeatable; can assert both responses and database or application state; easy to run during development | Cover only the identities, objects, and routes the team models | Core authorization rules and regression prevention |
| Dynamic security testing | Can exercise a running application and discover reachable routes or input patterns | May not know the intended access policy; can miss cases that require particular identities or relationships | Additional coverage in a controlled test environment |
| Property-based or matrix-driven tests | Can generate combinations of users, objects, and actions; useful for broad policy invariants | Requires careful fixtures and clear invariants; failures may need investigation to identify the scenario | Systems with many object types, roles, or relationships |
| Code review and static analysis | Can identify unscoped data access or inconsistent authorization patterns before runtime | Cannot always determine real permissions or runtime context from code alone | Reviewing shared data-access layers and authorization changes |

Automated testing should reflect meaningful relationships, not just random IDs. For example, test a non-owner, a team member, a user with an explicit share, and an administrator if those roles exist. Treat each relationship as a deliberate fixture with an expected result.

## Choose a defensive design that fits the access model

### Option 1: Scope data access to the principal

A query can include the caller’s identity or permitted tenant, so unauthorized records are not selected in the first place. This makes the access rule visible near data retrieval and can reduce the chance that a later code path forgets a separate check.

**Useful when:** access rules are simple and consistently expressible as a data scope, such as records belonging to one user or tenant.

**Tradeoffs:** ownership-only filters can break legitimate sharing or delegated access. Complex rules may produce complicated queries, and developers still need to consider field-level permissions and actions that are not simple reads.

### Option 2: Use a centralized authorization policy

A policy layer can answer a question such as whether a principal may read, update, or delete a particular object. Keeping policy logic centralized can improve consistency across routes and services.

**Useful when:** multiple endpoints share complex rules involving roles, memberships, object state, or delegated access.

**Tradeoffs:** a centralized policy helps only if every relevant code path calls it with the correct principal, action, and object. Review background jobs, exports, bulk operations, and alternate API versions too.

### Option 3: Combine scoped queries with explicit policy checks

Many applications use a layered approach: restrict candidate records through the data-access layer, then apply a policy for action-specific rules. For example, a team scope may identify documents visible to a user, while a separate rule decides whether that user may delete one.

**Useful when:** the application has both broad tenant or membership boundaries and distinct permissions for actions.

**Tradeoffs:** duplicated or inconsistent rules can emerge if the query and policy are maintained separately. Document which layer enforces which invariant, and test both allowed and denied cases.

### Design criteria

When selecting a design, consider:

- **The relationship model:** ownership, tenant membership, sharing, delegation, or public access.
- **The actions supported:** read, update, delete, export, approve, and any domain-specific operation.
- **Consistency across entry points:** REST routes, GraphQL resolvers, background jobs, batch imports, and internal services.
- **Failure behavior:** whether denied requests return `403` or conceal object existence with `404`, and whether errors expose sensitive details.
- **Maintainability:** whether developers can see and test the rule without reimplementing it in every handler.
- **Performance and data consistency:** whether the chosen checks can be enforced safely with the application’s datastore and transaction model.

Regardless of the design, do not treat an unguessable identifier, client-side filtering, or a hidden UI control as authorization. The server must enforce the access decision for every request.

## Common testing pitfalls and troubleshooting

- **Testing only sequential IDs:** Non-sequential identifiers do not prove access control is correct. Test authorization using IDs deliberately created for different lab users.
- **Using the same identity by mistake:** Confirm which token the test sends, and verify the application maps it to the expected principal. A successful request may simply be using the owner’s credentials.
- **Treating every error as a pass:** A `500`, timeout, or malformed response does not demonstrate correct authorization. Investigate the failure and verify the object state.
- **Checking status but not content:** An endpoint might return an error while including sensitive fields in the body. Inspect headers and response content as well as status.
- **Ignoring side effects:** Re-read the object or inspect lab state after a denied mutation.
- **Missing alternate routes:** The same object may be available through a collection filter, nested endpoint, export, batch action, or another API version.
- **Using unrealistic fixtures:** A test can produce false results if its users, tenant memberships, or sharing relationships do not match the application’s real authorization model.
- **Leaving test data behind:** Use disposable records and cleanup routines. Avoid destructive tests on shared or production data unless specifically approved and controlled.

If a test unexpectedly returns `200`, first verify the intended identity and object relationship, then inspect the route’s server-side lookup and policy enforcement. If it returns `403` or `404` but the object changed, trace the mutation path and confirm the authorization check runs before the write and within the appropriate transaction or consistency boundary.

## FAQ

### Is changing an object ID enough to test for BOLA?

It can be a useful starting check in a lab, but it is not sufficient by itself. Test with known objects belonging to different principals, exercise relevant actions, and verify both returned data and side effects. Also test sharing and team relationships if the application supports them.

### Should an API return `403` or `404` for an inaccessible object?

Either can be appropriate. `403` clearly communicates that access is denied; `404` may avoid confirming that the object exists. Pick a consistent behavior based on the application’s disclosure requirements, and ensure neither response reveals protected content.

### Do UUIDs prevent BOLA?

No. UUIDs can make identifiers less predictable, but authorization must not depend on whether an ID is easy to guess. A caller who obtains a valid identifier must still be denied unless policy grants access.

### Can automated API tests prove that an API is free of BOLA?

No finite test suite proves that all possible authorization paths are correct. Automated tests are valuable regression controls when they cover the application’s roles, object relationships, actions, and alternate routes. Combine them with design review and testing in an explicitly authorized environment.

## Conclusion

BOLA testing checks whether an API enforces permissions for each object and action—not merely whether a caller is authenticated or can reach an endpoint. In an authorized lab, start with a written access policy, create separate test identities and objects, exercise reads and mutations, and verify that denied operations disclose no protected data or change no state.

Choose a defensive design that matches the application’s access model. Scoped data queries, centralized policies, or a carefully tested combination can all be appropriate. The key is consistent server-side enforcement across every route and code path, backed by repeatable tests that reflect real user and object relationships.
