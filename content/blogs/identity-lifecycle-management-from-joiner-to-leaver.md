# Identity Lifecycle Management From Joiner to Leaver

A person’s access needs change throughout their relationship with an organization. New employees need accounts and role-appropriate access; people who change jobs need access adjusted; and departing employees need access removed promptly and verifiably. When these events are handled inconsistently, organizations can accumulate excessive permissions, orphaned accounts, and gaps in audit evidence.

Identity lifecycle management is the set of processes and controls used to create, modify, review, and remove digital identities and their access. This guide explains the joiner, mover, and leaver model, the systems and decisions behind it, common security risks, and practical ways to make lifecycle controls more reliable.

## What identity lifecycle management covers

Identity lifecycle management connects a person’s status and role to the accounts, credentials, and permissions they need across an organization’s systems. It commonly involves:

- **Authoritative data:** Records that establish a person’s employment or other relationship with the organization, often held in an HR system or a contractor-management system.
- **Identity governance:** Policies and workflows for requesting, approving, reviewing, and removing access.
- **Directories and identity providers:** Services that store identities and support authentication and access policies.
- **Provisioning and deprovisioning:** The creation, change, suspension, or removal of accounts and entitlements in connected applications.
- **Evidence and monitoring:** Records that help teams verify what happened, when it happened, and who approved or performed it.

These parts may be delivered by different systems. The goal is not simply to automate account creation. It is to maintain a trustworthy relationship between a person’s current status, their assigned access, and the controls that protect that access.

## The joiner, mover, and leaver model

A useful lifecycle model has three primary events: **joiner**, **mover**, and **leaver**. Organizations may also define distinct flows for temporary workers, interns, vendors, returning employees, or people on leave.

### Joiner: establish the right access

A joiner event begins when an authorized source records a new relationship, such as a confirmed hire or approved contractor engagement. The process should establish a unique identity and provide the access needed for the person’s role—no more than necessary.

A typical workflow may:

1. Receive a validated identity record and an effective start date.
2. Check that required attributes are present, such as a unique worker identifier, manager, department, location, and worker type.
3. Create or activate the person’s core identity at the appropriate time.
4. Assign baseline access according to role, location, or other approved attributes.
5. Route exceptional or sensitive access through approval.
6. Enroll the person in required authentication and security processes.
7. Record the outcome and identify any failed application provisioning tasks.

The exact timing matters. Creating access too early can expose accounts before a person is authorized to use them. Creating it too late can disrupt onboarding and encourage unsafe workarounds, such as shared accounts. A controlled process uses a defined effective date and handles exceptions deliberately.

### Mover: adjust access when responsibilities change

A mover event occurs when a person changes role, department, manager, location, or another attribute that affects access. This is often the most difficult lifecycle event because access can accumulate: new permissions are added while old ones remain.

A sound mover process evaluates both sides of the change. It should determine what access is newly required and what access is no longer justified. For example, an employee transferring from finance to engineering may need new development tools while losing access to finance systems. Simply applying the new role’s access without removing the old role’s permissions can create unnecessary privilege and separation-of-duties conflicts.

Define how to handle overlapping roles, temporary assignments, and delayed changes. Some access may remain appropriate for a documented transition period, but it should have an owner, an expiration or review date, and a reason. Avoid treating a manager change alone as proof that a person’s job responsibilities have changed.

### Leaver: remove access and close the loop

A leaver event begins when an authorized source records a termination, contract end, or other end of relationship. The workflow should act according to the effective departure time and the organization’s policy. Involuntary departures or elevated risks may require coordinated action at a specific time; ordinary departures may follow a planned checklist.

A complete leaver process considers more than disabling a directory account. It may need to:

- Disable or remove accounts in connected applications and infrastructure.
- Revoke sessions, refresh tokens, credentials, API keys, certificates, and other authentication material where applicable.
- Remove group memberships, role assignments, and delegated access.
- Transfer ownership of business data, workflows, and resources through an approved process.
- Recover or disable managed devices and revoke device access when appropriate.
- Preserve records and data according to legal, regulatory, and retention requirements.
- Confirm completion and escalate failed or unsupported deprovisioning tasks.

Disabling a central account does not necessarily terminate every existing session or invalidate every credential in every application. The behavior depends on the application, its integrations, token lifetime, and revocation mechanisms. Leaver controls should account for these differences and verify high-risk systems directly.

## Designing a reliable lifecycle architecture

### Establish authoritative sources and ownership

Decide which system is authoritative for each important attribute and event. HR may be authoritative for employee status, while a contractor system may own vendor engagement dates. A manager or system owner may be responsible for approving a particular entitlement. Avoid allowing several sources to make conflicting changes to the same identity attribute without a documented precedence rule.

Map the data flow from the source to the identity platform and target applications. Define who owns data quality, integration failures, and exceptions. Missing or stale manager, department, or end-date data can undermine otherwise well-designed automation.

### Use stable identifiers and controlled attributes

Use a stable, unique identifier to correlate records across systems. Email addresses and usernames can change or be reassigned, so they are generally poor choices as the sole identity-matching key. Define how duplicate records, name changes, rehires, and identity merges are handled, and require human review when a match is uncertain.

Treat attributes used for access decisions as security-sensitive data. Restrict who can change them, validate values, monitor changes, and limit access to personal information. An attacker or an erroneous process that changes a department or worker type could trigger inappropriate access if those attributes drive provisioning.

### Define access rules and exceptions

Role-based access can provide a useful baseline when roles are clear and maintained. Attribute-based rules can support more contextual decisions, such as assigning access based on department, location, or worker type. In practice, organizations often combine approaches: a standard role grants common access, while separate requests and approvals handle sensitive or uncommon entitlements.

Document who may request and approve access, what evidence is required, and how conflicts are resolved. For sensitive permissions, avoid relying on a single broad role or an approval that is automatically granted by the requester’s own attributes. Consider separation of duties, privileged access controls, and periodic reviews for high-impact entitlements.

### Automate carefully and make failures visible

Provisioning standards and connectors, including SCIM where supported, can help synchronize identity and account changes. Their exact behavior varies by implementation. Confirm how each application handles creation, updates, deactivation, deletion, group membership, and errors before relying on an integration for a security-critical control.

Automation should be observable. Record the triggering event, the source data used, approvals, actions attempted, results, and any exception handling. Alert on failed or delayed actions, especially for urgent leaver events and privileged access. A successful update in the identity platform is not proof that every downstream application completed the change.

## Practical example: a mover from finance to engineering

Suppose an employee transfers from finance to engineering on a specific effective date. A defensible workflow might:

1. Receive the approved role change from the authoritative source.
2. Validate the employee identifier, new department, manager, and effective date.
3. Calculate the access changes from the approved engineering role and relevant attributes.
4. Identify finance entitlements that are no longer justified.
5. Require separate approval for any sensitive engineering access, such as production administration.
6. Apply removals and additions according to the organization’s transition policy.
7. Check application results and flag any unsupported or failed changes for the appropriate owner.
8. Retain an audit record of the change and any approved temporary access.

The important design choice is to treat the move as both an assignment and a removal event. If the process cannot determine whether old access should be removed, it should route the ambiguity to an accountable owner instead of silently preserving permissions indefinitely.

## Common risks and defensive recommendations

### Stale or excessive access

**Risk:** Old permissions remain after a move, or access persists because an application was missed during onboarding or offboarding.

**Defenses:** Maintain an application inventory and ownership records; reconcile assigned access against source records; review high-risk entitlements; and track exceptions with owners and expiration dates.

### Orphaned and duplicate accounts

**Risk:** Accounts become disconnected from a known person after identity matching errors, system migrations, or changes to usernames and email addresses.

**Defenses:** Match using stable identifiers, monitor for duplicate and uncorrelated accounts, and require investigation before linking or merging records. Include non-human and shared accounts in a separate inventory and lifecycle process.

### Delayed leaver action

**Risk:** A source-system delay, integration failure, or unclear responsibility leaves access active after a person’s authorized relationship ends.

**Defenses:** Define event timing and escalation paths, test urgent and standard departure scenarios, monitor completion against service expectations, and provide a controlled manual process for urgent cases. Record manual actions and reconcile them with automated systems afterward.

### Overreliance on central disablement

**Risk:** Teams assume that disabling a central identity removes all application access, even when local accounts, active sessions, or independently issued credentials remain.

**Defenses:** Classify applications by impact and integration capability. Test revocation behavior, identify local or emergency accounts, and include application-specific checks for critical systems.

### Uncontrolled attribute changes

**Risk:** Incorrect or malicious changes to identity data result in inappropriate access.

**Defenses:** Restrict write access to authoritative attributes, log and monitor changes that affect access, validate data at integration boundaries, and require approval for sensitive exceptions.

## How to measure and test the process

Useful measures focus on control effectiveness and operational health rather than account counts alone. Consider tracking:

- Time from an authorized event to completed provisioning or deprovisioning.
- Failed, delayed, or manually completed application actions.
- Accounts that cannot be correlated to a current person or approved service owner.
- Access exceptions past their review or expiration date.
- Completion of reviews for high-risk entitlements.
- Differences between expected and observed access in critical applications.

Test the lifecycle with realistic scenarios: a standard hire, a rehire, a contractor with an end date, a department transfer, an urgent departure, a failed application connector, and a person with privileged access. Verify the outcomes in target systems, not only in the workflow dashboard. Retain evidence in line with organizational policy and applicable retention requirements.

## FAQ

### What is identity lifecycle management?

Identity lifecycle management is the process of creating, changing, reviewing, and removing digital identities and their access as a person’s relationship with an organization changes. It commonly includes joiner, mover, and leaver workflows.

### What is the difference between identity lifecycle management and access management?

Identity lifecycle management governs how identities and their access change over time. Access management focuses on controlling access to resources, often at the point of authentication or authorization. The disciplines overlap: lifecycle processes supply and update the identities and permissions that access controls use.

### Does disabling a user in a directory revoke all access?

Not necessarily. Connected applications may have local accounts, independent credentials, active sessions, or different token-revocation behavior. Confirm each application’s integration and revocation behavior, and verify critical systems as part of offboarding.

### How should organizations handle contractor access?

Use an accountable source for the engagement, a unique identity, a named sponsor or owner, and a defined end date. Review extensions before they take effect, and ensure the leaver process runs when the engagement ends. Apply access appropriate to the contractor’s role and avoid treating contractor accounts as informal exceptions.

## Conclusion

Effective identity lifecycle management links trustworthy identity data to clear access rules, accountable approvals, reliable provisioning, and verified removal. The joiner, mover, and leaver model provides a practical structure, but each organization must account for its applications, workforce types, risk levels, and operational requirements. By handling additions and removals together, monitoring failures, and testing real outcomes in connected systems, security teams can reduce access gaps and make lifecycle decisions easier to explain and audit.
