# gRPC Security and Mutual TLS

gRPC uses HTTP/2 to carry remote procedure calls, but the transport alone does not decide who is allowed to call a method. A secure design must protect data in transit, authenticate the endpoints, and enforce authorization for each operation.

Mutual TLS (mTLS) is one way to authenticate both sides of a gRPC connection. It can be a strong fit for service-to-service communication, but it is not a complete API security strategy by itself. This guide explains how gRPC security and mutual TLS work, compares common approaches, and offers practical criteria for choosing a defensive design.

## What does gRPC mutual TLS do?

With ordinary server-authenticated TLS, a client validates the server's certificate. This helps the client confirm that it connected to the expected service and establishes an encrypted connection. The server does not necessarily authenticate the client at the TLS layer.

With mTLS, the server also requests and validates a client certificate. In a typical handshake:

1. The client connects and negotiates TLS for the HTTP/2 connection.
2. The server presents its certificate and proves possession of the corresponding private key.
3. The client validates the server certificate against a trusted certificate authority (CA) and checks that the name it intended to reach matches the certificate.
4. The server requests a client certificate.
5. The client presents its certificate and proves possession of its private key.
6. The server validates the client certificate against its configured trust roots and certificate requirements.

After the handshake, gRPC sends RPC traffic over the protected connection. TLS provides confidentiality and integrity in transit, while certificate validation provides peer authentication. Authorization remains an application responsibility: a valid certificate does not automatically grant permission to call every RPC.

## How gRPC uses TLS

In gRPC, TLS is configured as a transport credential. In Go, the `credentials` package adapts a `tls.Config` for gRPC. Other gRPC language implementations provide their own transport credential APIs, but the security principles are the same.

For server authentication, the server needs a certificate and private key. The client needs a trust store containing the CA that issued the server certificate, or another appropriate trust configuration. For mTLS, the server also needs a trust store for client certificates, and the client must present a suitable certificate and private key.

Certificate name validation matters. A client connecting to `grpc.example.test` should validate that name against a DNS Subject Alternative Name (SAN) in the server certificate. For an IP address, the certificate needs a matching IP SAN. Do not disable verification to work around a name mismatch; correct the certificate or the connection target instead.

## Configure an mTLS gRPC server in Go

The following example shows the core server-side TLS configuration. It loads a server certificate and a CA certificate used to validate clients. Production code should also handle errors, listener setup, shutdown, and certificate lifecycle.

```go
serverCert, err := tls.LoadX509KeyPair("server.crt", "server.key")
if err != nil {
    return err
}

clientCAs := x509.NewCertPool()
clientCA, err := os.ReadFile("client-ca.crt")
if err != nil {
    return err
}
if ok := clientCAs.AppendCertsFromPEM(clientCA); !ok {
    return errors.New("no client CA certificates found")
}

tlsConfig := &tls.Config{
    Certificates: []tls.Certificate{serverCert},
    ClientCAs:    clientCAs,
    ClientAuth:   tls.RequireAndVerifyClientCert,
    MinVersion:   tls.VersionTLS12,
}

grpcServer := grpc.NewServer(
    grpc.Creds(credentials.NewTLS(tlsConfig)),
)
```

`RequireAndVerifyClientCert` makes a client certificate mandatory and asks Go's TLS implementation to verify it using the configured client trust roots. The client certificate should be issued for client authentication. Keep the server private key protected, limit access to it, and avoid putting production keys in source control or container images.

## Configure an mTLS gRPC client in Go

The client needs to trust the CA that issued the server certificate and needs its own client certificate and key. This example uses an explicit CA pool; a deployment that relies on system trust roots can configure that trust model instead.

```go
roots := x509.NewCertPool()
serverCA, err := os.ReadFile("server-ca.crt")
if err != nil {
    return err
}
if ok := roots.AppendCertsFromPEM(serverCA); !ok {
    return errors.New("no server CA certificates found")
}

clientCert, err := tls.LoadX509KeyPair("client.crt", "client.key")
if err != nil {
    return err
}

tlsConfig := &tls.Config{
    RootCAs:      roots,
    Certificates: []tls.Certificate{clientCert},
    MinVersion:   tls.VersionTLS12,
}

conn, err := grpc.NewClient(
    "grpc.example.test:443",
    grpc.WithTransportCredentials(credentials.NewTLS(tlsConfig)),
)
if err != nil {
    return err
}
defer conn.Close()
```

The target name must match the server certificate's SAN. Avoid setting `InsecureSkipVerify` as a production workaround: it disables normal certificate verification unless you replace it with a carefully implemented verification procedure. Prefer correcting the certificate, trust roots, or target name.

## mTLS compared with other gRPC security approaches

The right design depends on where the connection runs, which identities are available, and how access should be granted. These approaches can also be combined.

| Approach | What it provides | Useful when | Important limitations |
|---|---|---|---|
| Server-authenticated TLS | Server authentication and encrypted, integrity-protected transport | Clients need to verify a service, but client identity is handled elsewhere | Does not authenticate the client at the TLS layer |
| Mutual TLS | TLS-level authentication of both client and server, plus protected transport | Services have manageable certificate identities and need strong workload authentication | Requires certificate issuance, distribution, rotation, and trust management; authentication is not authorization |
| Bearer tokens or API keys over TLS | Application-level credentials that can represent a user, tenant, or delegated scope | Identity is tied to a person or application account, or credentials need application-level scopes | Credentials must be protected; the server must validate them and enforce access rules; they do not replace TLS |
| Service mesh or proxy-managed mTLS | A platform or proxy manages encrypted, authenticated service connections | A platform team needs consistent service-to-service policy across many workloads | Application and infrastructure responsibilities must be clear; proxy identity does not automatically authorize every RPC |

A common design uses mTLS to authenticate a workload and a token or application identity to represent an end user. The service can then make authorization decisions using both identities. Avoid treating a certificate's common name or another unvalidated field as an authorization policy. Map verified certificate identity to an explicit, controlled principal and apply method-level rules.

## Authentication is not authorization

A successful mTLS handshake answers a question such as, “Is this peer presenting a certificate issued by a CA I trust, for an identity I recognize?” It does not answer, “May this peer call `DeleteAccount`?”

Use gRPC interceptors or equivalent application middleware to enforce authorization consistently. Consider policies that account for the RPC method, authenticated workload identity, user identity where applicable, tenant boundaries, and request context. Deny access by default, and avoid relying on client-supplied metadata as proof of identity unless it is independently authenticated and validated.

Also consider what happens when TLS terminates at a load balancer or proxy. The backend connection may have a different security boundary from the external connection. Decide which component authenticates the original client, how that identity is conveyed to the application, and how the application prevents an untrusted caller from forging identity headers or metadata.

## Choosing a defensive design

Use these questions to select an approach:

1. **Who is connecting?** Workload identities often fit mTLS well. Human users and delegated access commonly require application-level authentication as well.
2. **Where does the connection terminate?** Determine whether TLS ends in the application, a sidecar, or an ingress proxy. Document the protections on every hop that carries sensitive data.
3. **Can you operate certificate lifecycle safely?** mTLS depends on trusted issuance, secure key storage, renewal, revocation or replacement procedures, and removal of identities that should no longer connect.
4. **What is the authorization boundary?** Define which authenticated identities may invoke which RPCs. Do not use successful TLS authentication as a substitute for this policy.
5. **How are failures handled?** Plan for expired certificates, unknown CAs, name mismatches, unavailable identity services, and rotation events. Fail closed for authentication failures rather than silently falling back to an unauthenticated connection.
6. **What does the platform already manage?** A service mesh can simplify certificate distribution in some environments, while direct application TLS may be easier to reason about in a smaller system. Verify the actual configuration and operational ownership rather than assuming the platform provides every needed control.

For internal service-to-service APIs, mTLS is often a strong option when workload certificates can be managed reliably. For public APIs, server-authenticated TLS is essential, while client authentication may be better handled with tokens, application credentials, or a combination. The choice should reflect the identity and authorization model, not just the transport protocol.

## Operational security recommendations

- **Use a deliberate trust model.** Separate trust roots where appropriate, and avoid trusting a broad CA when a narrower issuing authority is sufficient.
- **Protect and rotate private keys.** Restrict key access, use an appropriate secret-management mechanism, and define a tested renewal process. Static certificates loaded at startup may require a controlled restart or an explicit reload mechanism to take effect.
- **Account for long-lived connections.** Existing HTTP/2 connections can remain open after certificate material changes. Test how renewal affects reconnects and establish a way to retire connections when required.
- **Use modern TLS settings.** Set a minimum protocol version appropriate to the environment; TLS 1.2 is a reasonable compatibility floor for many deployments, while TLS 1.3 may be available. Do not enable obsolete protocol versions or weak cipher configurations without a specific, justified compatibility requirement.
- **Validate certificate purpose and names.** Issue certificates with the right SANs and intended key usage or extended key usage. Keep client and server identity roles clear.
- **Monitor authentication failures.** Log useful connection and authorization outcomes without logging private keys, bearer tokens, or other secrets. Protect logs because identity and metadata can be sensitive.
- **Test denial paths.** Verify that connections fail for missing, expired, untrusted, or mismatched certificates, and that authenticated clients are still denied RPCs they are not authorized to call.
- **Keep dependencies and runtimes updated.** Use supported gRPC and TLS library versions, and review security advisories for the components in your deployment.

## Troubleshooting common mTLS failures

**Unknown authority or certificate verify errors:** Confirm that the verifier trusts the CA that issued the peer certificate and that the required intermediate certificates are available. Check that the correct trust pool is configured on the correct side.

**Name mismatch:** Compare the connection target with the server certificate's DNS or IP SAN. A certificate's Common Name alone should not be relied on as a replacement for a correct SAN.

**Client certificate required:** Confirm that the client loaded and presented its certificate and private key, and that the server is configured to require and verify client certificates. Check that the client certificate is valid for client authentication and chains to a CA trusted by the server.

**Handshake works but an RPC is denied:** This is likely an application authorization issue rather than a TLS problem. Inspect the authenticated identity mapping, method policy, and any token or tenant context required by the RPC.

**A rotated certificate appears ineffective:** Check whether the process reloads certificate files and whether the client is reusing an existing HTTP/2 connection. Test renewal and reconnect behavior in a staging environment before relying on it in production.

## FAQ

### Does gRPC require mutual TLS?

No. gRPC can use TLS that authenticates only the server, or it can use other configured transport credentials. mTLS is an option when the server also needs certificate-based client authentication.

### Does mTLS encrypt gRPC traffic?

Yes. A properly established TLS connection protects data in transit against eavesdropping and tampering. The peers must still validate certificates correctly, and the connection does not protect data after it reaches an endpoint.

### Is mTLS enough to secure an API?

No. It authenticates peers at the transport layer, but you still need authorization, input validation, sensible resource limits, secure secret handling, and appropriate monitoring. A trusted client certificate should not grant unrestricted access by default.

### Can I use tokens with mTLS?

Yes. A service can use mTLS for workload authentication and a token for user or delegated identity. Validate each credential for its intended purpose and define how the identities combine in authorization decisions.

## Conclusion

gRPC mutual TLS can provide strong, two-way authentication and protected transport when certificates, trust roots, and key lifecycles are managed carefully. It is most effective as one layer in a broader API security design: authenticate the right identities, authorize each RPC explicitly, secure every transport hop, and test both expected access and failure cases. Choose direct TLS, mTLS, application credentials, or platform-managed security according to your identity model and operational capabilities.
