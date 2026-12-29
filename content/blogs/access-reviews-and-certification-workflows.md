# Access Reviews and Certification Workflows

Access can become outdated as people change roles, projects end, and systems evolve. A user may retain permissions from a former job, a contractor account may remain active after an engagement, or a service account may have broader privileges than its workload requires. These conditions increase the risk of unauthorized access and make it harder to demonstrate that permissions are being governed.

Access reviews and certification workflows provide a structured way to check whether access is still appropriate. For security professionals, the challenge is not simply asking someone to approve a list. Effective reviews depend on accurate identity and entitlement data, informed reviewers, clear decisions, and reliable follow-through when access needs to change.

## What is an access review?

An access review is a periodic or event-driven assessment of who has access to a resource and whether that access remains justified. The resource might be an application, cloud account, business data set, directory group, privileged role, or physical access system.

A review typically asks a responsible person to decide whether each access assignment should be:

- **Kept:** The access is still needed and appropriate.
- **Removed:** The access is no longer justified.
- **Changed:** The user needs a different role or level of access.
- **Escalated:** The reviewer lacks the context or authority to decide.

The exact choices depend on the organization and the review process. The essential requirement is that decisions are explicit and can be tied to an identity, an access assignment, a reviewer, and a defined review period.

## What is access certification?

Access certification is the formal attestation that access has been reviewed and that a decision has been recorded. In some organizations, the terms *access review* and *access certification* are used interchangeably. In others, a review describes the assessment activity, while certification describes the documented approval or rejection of access.

Certification is not proof that access is safe merely because someone clicked an approval button. Its value depends on the quality of the evidence presented, the reviewer’s knowledge, the decision criteria, and the completion of any required remediation. A certification record should show what was reviewed, who made the decision, when it occurred, and what happened afterward.

## How certification workflows work

A certification workflow organizes the review from preparation through closure. A typical workflow includes these stages:

1. **Define the scope.** Select the applications, identities, roles, groups, or entitlements to review. Set the review period and identify exclusions.
2. **Prepare the data.** Collect identity and access information from authoritative sources. Resolve duplicate identities, stale records, and unclear ownership where possible.
3. **Assign reviewers.** Route each item to a manager, application owner, data owner, or other person who can make an informed decision.
4. **Present useful context.** Show the access being reviewed along with relevant details, such as the user’s role, employment status, last activity where available, access source, or business justification.
5. **Capture decisions.** Record approvals, removals, changes, and escalations with the reviewer and timestamp.
6. **Remediate.** Remove or adjust access that was denied, and track exceptions or failed actions until they are resolved.
7. **Close and retain evidence.** Reconcile the results, document outstanding items, and retain records according to organizational policy.

These steps can be supported by identity governance tools, ticketing systems, application-native controls, or a combination of processes. Automation can route tasks and track status, but it cannot make incomplete access data or uninformed decisions reliable.

## Common review models

Different review models address different risks. A mature identity and access management program may use several, depending on the system and the sensitivity of its data.

### Manager reviews

A manager checks whether direct reports still need their assigned access. Managers often understand job responsibilities, but may not know what a technical role or application permission actually allows. Provide plain-language descriptions and route highly technical or sensitive entitlements to an appropriate owner as well.

### Application or resource owner reviews

An application owner assesses access within a specific system. This can provide stronger context about roles and entitlements, particularly when the owner understands how permissions map to system capabilities. Define ownership and backup reviewers so that reviews do not stall when an owner leaves or is unavailable.

### Privileged access reviews

These focus on administrator accounts, elevated roles, emergency access, and other high-impact permissions. Because misuse or compromise can have broad consequences, privileged access often warrants more frequent review, narrower reviewer groups, and stronger evidence of business need. Apply the organization’s risk model rather than assuming one schedule fits every system.

### Group and entitlement reviews

Reviewing group membership or individual entitlements can reveal access that a broad account-level approval might hide. For example, a user may need access to an application but not to a sensitive administrative group within it. The review scope should make the effective permissions understandable, including access inherited through nested groups when that information is available.

### Event-driven reviews

Some changes justify a review outside the regular schedule. Examples include a role change, transfer to a sensitive team, contract end, acquisition, or a major change to an application’s permissions. Event-driven reviews complement periodic reviews; they do not replace the need to check for access that becomes inappropriate between events.

## Practical risks and failure modes

### Rubber-stamping and review fatigue

When reviewers receive large, repetitive campaigns with little context, they may approve everything to clear their queues. A completion rate alone does not show that decisions were meaningful. Break large campaigns into manageable scopes, prioritize higher-risk access, remove irrelevant records, and provide clear guidance for uncertain cases.

### Incomplete or stale access data

A review can only evaluate the information it receives. Missing applications, untracked local accounts, stale identity attributes, or incomplete group relationships can leave access outside the process. Compare review coverage with application inventories and identity sources, and make data quality gaps visible rather than treating them as successful certification.

### Reviewers without sufficient knowledge

A manager may know that an employee works on a project but not whether a particular entitlement allows access to production systems or sensitive records. Assign decisions to people with the right context, or provide clear descriptions and an escalation path. For especially sensitive access, consider whether independent approval or a second control is appropriate.

### Weak remediation follow-through

A denied access assignment is not remediated until the permission is actually removed or changed. Provisioning failures, disconnected systems, and unclear ownership can leave denied access in place. Track remediation separately from review completion, record exceptions, and verify the resulting access state when feasible.

### Conflicts of interest and separation of duties

A person should not automatically certify their own access or be the only approver of access they control. Identify potential conflicts, define alternate reviewers, and apply separation-of-duties checks where relevant to the organization’s processes and systems.

### Overreliance on last-login data

Recent activity can help prioritize investigation, but it is not a complete measure of need. Users may have legitimate access to seasonal systems, emergency functions, or resources they use infrequently. Likewise, activity does not prove that access is appropriate. Treat usage signals as context, not as an automatic approval or removal decision.

## Designing effective access reviews

### Start with risk and purpose

Define what each review is intended to control. A review of high-impact cloud roles may need more precision and urgency than a review of low-risk collaboration access. Set scope, frequency, decision deadlines, escalation rules, and evidence requirements based on the sensitivity of the access and the organization’s risk tolerance.

### Build a trustworthy inventory

Identify the applications and resources in scope, their owners, the identities that can access them, and the way permissions are assigned. Include non-human identities where applicable, such as service accounts and automation identities. These accounts may not have a human manager, so assign an accountable owner and define how their business purpose and continued need will be reviewed.

### Make access understandable

Present reviewers with more than a user name and a role label. Useful context may include the entitlement’s capabilities, the business justification, the assignment path, the person’s current role, and whether access is direct or inherited. Avoid exposing unnecessary sensitive data in the review interface or exported evidence; reviewers need relevant context, not unrestricted access to unrelated records.

### Set clear decision rules

Tell reviewers what counts as a valid reason to retain access, what to do when they are unsure, and how exceptions are approved. A missing response should not silently become an approval. Define what happens when deadlines pass, reviewers are unavailable, or the access owner is unknown.

### Measure outcomes, not just completion

Useful measures can include overdue decisions, unresolved remediation, exception age, access removed or changed, unassigned ownership, and the share of in-scope access covered by a completed review. Interpret these measures together. A high number of removals is not automatically evidence of success, and a high approval rate is not automatically evidence of failure; the quality of decisions and the completeness of coverage matter.

## Example: reviewing access after a role change

Suppose an employee moves from finance operations to software engineering. Their directory groups and application permissions may not all update at the same time. A role-change process can trigger checks for finance systems, sensitive data access, and engineering tools. The employee’s new manager can confirm role needs, while application owners assess permissions that require system-specific knowledge.

If a finance entitlement is denied, the workflow should create or initiate a removal action, track whether it succeeded, and retain evidence of the decision and outcome. If the engineering role requires a permission that appears unusual, the reviewer can request a justification or escalate it rather than choosing between an uninformed approval and a potentially disruptive removal.

This event-driven check does not replace periodic reviews. A later review can identify access that was missed, retained under an exception, or changed after the role transition.

## Security and audit considerations

Treat review records as security evidence. Protect them from unauthorized modification, limit access to sensitive review data, and retain them according to applicable policy and legal requirements. Record enough information to reconstruct the decision without collecting more personal or sensitive information than necessary.

The evidence should distinguish between a decision and its implementation. For example, an approval is not the same as a completed removal, and an open remediation item should not be represented as closed. Where an application cannot support automated changes, document the manual action, owner, and verification method.

Access reviews are one control within a broader identity and access management program. They work best alongside reliable joiner-mover-leaver processes, least-privilege design, strong authentication, privileged access controls, and timely access provisioning and deprovisioning. Reviews can find accumulated access, but they are not a substitute for preventing inappropriate access from being granted in the first place.

## Practical recommendations

- Inventory critical applications, identities, groups, and privileged entitlements before launching broad campaigns.
- Assign accountable owners for each system and define backup reviewers.
- Use risk-based scope and cadence, with focused attention on sensitive and privileged access.
- Give reviewers permission descriptions and relevant business context.
- Provide a clear path to request more information or escalate an uncertain decision.
- Track denied access through successful remediation, including manual changes and exceptions.
- Avoid treating non-response as approval; define escalation and overdue handling.
- Include service and automation identities with named owners and documented purposes.
- Review campaign coverage and data quality, not only reviewer completion rates.
- Test the workflow with a small, representative scope and refine it before expanding.

## FAQ

### How often should access reviews be performed?

There is no single interval that fits every environment. Set frequency according to risk, access sensitivity, regulatory or contractual obligations, and the rate at which access changes. Use event-driven reviews for significant changes where appropriate, alongside scheduled reviews for ongoing coverage.

### Who should certify access?

The reviewer should understand the person’s responsibilities or the resource’s permissions and have authority to make the decision. Managers, application owners, data owners, and privileged access owners may all be appropriate for different scopes. Avoid routing every decision to a reviewer who cannot interpret the access.

### Is access certification the same as user access provisioning?

No. Provisioning grants, changes, or removes access, usually in response to a request or lifecycle event. Certification evaluates whether existing access remains justified and records a decision. A certification workflow may trigger a provisioning or removal action, but the decision and the resulting change should be tracked separately.

### Should inactive accounts always be removed during a review?

Not automatically. Inactivity may be a useful signal, but some legitimate accounts are used infrequently. Confirm the account’s owner and purpose, consider the system’s usage patterns, and follow the organization’s policy before removing or disabling access.

### What should happen when a reviewer does not respond?

A missed deadline should remain visible as an outstanding decision, not be silently treated as approval. Escalate to a designated alternate or owner, document the outcome, and apply any temporary safeguards required by the organization’s risk policy.

## Conclusion

Access reviews and certification workflows help organizations find and address permissions that no longer match business needs. Their effectiveness depends on trustworthy access data, suitable reviewers, understandable evidence, explicit decisions, and verified remediation. By designing reviews around risk and making ownership clear, security teams can make certification more than a periodic checkbox—and use it as a practical part of ongoing identity and access management.
