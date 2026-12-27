# API Error Messages and Information Disclosure

An API error is more than a response to a failed request: it is information sent to whoever made that request. A clear message can help a developer fix a malformed payload, while an overly detailed one can expose stack traces, database structure, internal hostnames, or authentication details.

The goal is not to make every error vague. It is to decide which information a client needs, which information belongs in protected operational records, and how to keep those channels separate. This guide compares common approaches to **api error messages information disclosure**, explains their tradeoffs, and offers criteria for choosing a defensive design.

## What information can an API error disclose?

Information disclosure happens when a response reveals details that help someone understand or probe the system beyond what they need to use the API. Error messages can disclose information through their body, headers, status codes, timing, or differences between otherwise similar responses.

Examples include:

- **Implementation details:** stack traces, framework versions, source paths, class names, or database driver messages.
- **Data structure:** table names, column names, internal identifiers, or unfiltered validation details.
- **Infrastructure:** internal IP addresses, hostnames, storage locations, or service names.
- **Secrets and sensitive values:** tokens, API keys, credentials, or personal data copied from a request or exception.
- **Resource and account state:** whether a user, tenant, or object exists, or whether an account has a particular status.

The risk depends on context. A field-level validation message may be appropriate for a public API. A message that distinguishes between an unknown username and an incorrect password may enable account enumeration. An error that exposes an SQL query is rarely useful to an API consumer and can give an attacker a clearer map of the system.

## The design tradeoff: useful feedback versus unnecessary detail

There are two common extremes, and neither is a good default for every API.

### Generic errors

A generic response might say `Request failed` or `Internal server error` without explaining the specific cause.

**Advantages:**

- Reduces the chance of exposing implementation details.
- Gives the API team more control over what is returned during unexpected failures.
- Can make sensitive workflows harder to probe through differences in response text.

**Disadvantages:**

- Leaves legitimate developers unsure how to correct a request.
- Can encourage unnecessary retries or support requests.
- May hide actionable client errors, such as a missing required field.

Generic responses are most useful for unexpected server failures and operations where revealing the exact reason could expose sensitive state. They are often frustrating when applied indiscriminately to ordinary input errors.

### Detailed errors

A detailed response might identify a field, explain a constraint, or describe the expected format.

**Advantages:**

- Helps clients correct requests without guesswork.
- Makes integrations easier to test and maintain.
- Supports predictable client behavior when errors use stable codes and structures.

**Disadvantages:**

- Can expose internal details if messages are copied directly from exceptions or dependencies.
- May reveal whether protected resources or accounts exist.
- Can create a compatibility problem if clients rely on unstable prose instead of documented error codes.

Detailed errors are appropriate when the information is intentionally designed for clients and does not reveal protected state. The important distinction is between **actionable public detail** and **raw internal detail**.

## Choose the response detail by error type

A practical design classifies errors before deciding what to return. The status code communicates a broad outcome; a stable error code and carefully selected fields can provide additional client guidance.

| Error category | Useful client response | Information to keep out of the response |
|---|---|---|
| Malformed request | Explain that the request could not be parsed and identify the expected format when safe | Parser stack trace, source file, internal parser configuration |
| Input validation | Identify an allowlisted field and a safe constraint, such as “must be a valid date” | Submitted secrets, raw validator exceptions, database column details |
| Authentication | Give a consistent authentication failure and document how to authenticate | Whether a particular account exists, credential values, token contents |
| Authorization | Explain that the operation is not permitted, when revealing the resource is safe | Details about protected objects or another user’s permissions |
| Conflict | Explain the conflict in terms the client can resolve, such as a version mismatch | Internal locking, transaction, or storage implementation details |
| Unexpected server failure | Return a generic message and a correlation identifier | Stack traces, SQL, hostnames, dependency responses, environment variables |

The exact status codes depend on your API contract. Common choices include `400` for a malformed request, `401` for missing or invalid authentication, `403` for a request that is not permitted, `409` for a conflict, and `500` for an unexpected server error. Some APIs use `422` for syntactically valid requests that fail semantic validation. Choose and document a consistent convention rather than assuming every client expects the same mapping.

For sensitive resources, consider whether a response should distinguish “not found” from “not allowed.” Returning the same status and a similar body in both cases can reduce information exposed to an unauthorized caller. This choice can also affect client usability and monitoring, so apply it deliberately and keep behavior consistent across relevant endpoints.

## Use a stable error format

A consistent format helps clients handle failures without depending on prose that may change. One option is the Problem Details format defined in [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457), which defines fields such as `type`, `title`, `status`, `detail`, and `instance`. APIs can also add documented extension fields, such as a stable machine-readable error code.

For example, a safe validation response could look like this:

```json
{
  "type": "https://api.example.com/problems/validation-error",
  "title": "Request validation failed",
  "status": 422,
  "code": "VALIDATION_ERROR",
  "errors": [
    {
      "field": "startDate",
      "code": "INVALID_FORMAT",
      "message": "Use the YYYY-MM-DD format."
    }
  ]
}
```

Only include fields your API has chosen to expose. In particular, avoid reflecting submitted values by default: a rejected value might contain a password, token, personal data, or attacker-controlled text. Keep `field` names and error codes allowlisted, and make sure messages do not come directly from database or framework exceptions.

## Separate client responses from operational diagnostics

A strong defensive design uses two information channels:

1. **Client response:** small, documented, stable, and limited to information needed to handle the failure.
2. **Protected diagnostics:** enough context for authorized operators to investigate, with access controls, retention rules, and redaction appropriate to the data.

A correlation or request ID can connect the two. Return the identifier to the client, then include it in relevant logs and traces. Do not treat a request ID as a secret or as authorization; its purpose is to help locate an event, not grant access to diagnostic data.

Here is a simplified Express-style example. It assumes that `PublicApiError` is an application-defined error containing only a reviewed public code and message, and that `redactForLogs` is implemented to remove secrets and sensitive request data before logging.

```js
app.use((err, req, res, next) => {
  const requestId = req.id;
  const isPublicError = err instanceof PublicApiError;
  const status = isPublicError ? err.status : 500;

  logger.error(
    { requestId, error: redactForLogs(err) },
    "API request failed"
  );

  const body = isPublicError
    ? {
        type: err.type,
        title: err.publicMessage,
        status,
        code: err.code,
        requestId
      }
    : {
        type: "about:blank",
        title: "Internal Server Error",
        status,
        code: "INTERNAL_ERROR",
        requestId
      };

  res
    .status(status)
    .type("application/problem+json")
    .json(body);
});
```

This pattern is only as safe as its supporting code. Do not let arbitrary exceptions become `PublicApiError` instances with unreviewed messages. Also check what the logger captures: logging an entire request, response, or exception object can expose credentials or personal data even when the HTTP response is safe. Apply redaction and access controls to logs, and avoid recording sensitive values unless there is a clear, approved need.

## Practical implementation checklist

When designing or reviewing API errors:

1. **Define error categories.** Separate expected client errors from unexpected server failures and identify sensitive workflows.
2. **Document the response contract.** Specify status codes, stable error codes, fields, and whether clients may rely on particular details.
3. **Use allowlisted messages.** Build public messages from controlled templates instead of returning raw exception text.
4. **Minimize reflected input.** Do not echo passwords, tokens, full request bodies, or arbitrary invalid values into responses.
5. **Review response differences.** Compare status codes, bodies, headers, and other observable behavior for account and resource lookup flows.
6. **Keep diagnostics protected.** Redact sensitive data, limit access, and use a correlation ID to connect client reports with internal records.
7. **Test failure paths.** Include tests for validation failures, missing authentication, denied access, dependency timeouts, and unhandled exceptions. Assert that stack traces and secrets never appear in responses.
8. **Check every output channel.** Review response bodies, headers, gateway-generated errors, logs, traces, and monitoring events—not just the application’s main error handler.

## Common mistakes to avoid

- **Returning `err.message` for every exception.** Exception text can contain internal paths, queries, or values from the request.
- **Treating a generic message as the whole solution.** Status codes, response timing, headers, and endpoint behavior can also reveal information.
- **Exposing detailed validation output without review.** Framework validators may include submitted values or internal schema names.
- **Putting secrets in logs for debugging.** Internal logs are not automatically safe; they need appropriate redaction and access controls.
- **Using unstable prose as an API contract.** Clients should branch on documented codes or fields, not parse a sentence that may change.
- **Making all errors identical without considering usability.** Safe, actionable input guidance can improve client behavior without exposing internals.

## FAQ

### Should API error messages always be generic?

No. Use helpful, controlled messages for ordinary client errors when they do not expose sensitive information. Use generic responses for unexpected failures and cases where a more specific response could reveal protected state.

### Is returning a stack trace ever appropriate?

A production API response should not include a stack trace. In a local development environment, detailed diagnostics can help engineers, but keep development behavior separate from production configuration and avoid exposing it through publicly reachable systems.

### Should validation errors include the rejected value?

Usually not by default. Identify the field and explain the accepted format or constraint instead. Reflecting values can expose secrets or personal data and may create additional risks if clients display the response unsafely.

### How can clients get help when the response is generic?

Return a correlation ID and provide a documented support or diagnostics process. Authorized operators can use the ID to find protected logs or traces without sending internal details to every caller.

## Conclusion

API error messages should help legitimate clients recover while revealing no more than the request requires. Generic responses reduce exposure in sensitive and unexpected failure cases, while carefully designed detailed responses make validation and other expected errors easier to fix. A stable error format, allowlisted public messages, protected diagnostics, and tests for information leaks let teams balance those needs instead of choosing one extreme for every endpoint.
