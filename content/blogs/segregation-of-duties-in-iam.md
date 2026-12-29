# Segregation of Duties in IAM

Segregation of duties (SoD) is the practice of dividing sensitive work among people or identities so that one actor cannot complete a high-impact process without appropriate independent involvement. In identity and access management (IAM), it means designing and reviewing access so that permissions do not let one user perform conflicting actions across a workflow.

A common example is separating payment creation from payment approval. If one person can create a vendor, change its bank details, and authorize a payment, a single compromised or misused account may be enough to divert funds. Splitting those capabilities reduces the opportunity for error or abuse and makes independent review possible.

Effective segregation of duties in IAM is not simply a matter of assigning different job titles or creating more roles. Security professionals need to understand business workflows, map permissions to actions, identify combinations that create unacceptable risk, and choose safeguards proportionate to the impact. This guide explains how to do that, including common failure modes and practical assessment steps.

## What segregation of duties means in IAM

IAM governs how users and other identities—such as service accounts, applications, and automation—authenticate and access resources. SoD applies to the permissions and relationships that let an identity carry out tasks.

A **conflict** exists when a person or identity can perform incompatible actions, either through one permission set or by combining access from multiple roles, groups, applications, or environments. For example, a user might have one role that creates a production change and another that approves it. Each role may appear reasonable in isolation, while the combined access defeats the intended review.

SoD controls are commonly described in two ways:

- **Preventive controls** stop a conflicting assignment or action before it occurs. Examples include access policies that reject incompatible role combinations and workflows that require a different approver.
- **Detective controls** identify conflicts or suspicious activity after access is granted or an action takes place. Examples include access reviews, alerts, and audit-log analysis.

These controls can complement each other. Preventive controls reduce opportunities for a conflict; detective controls help identify policy gaps, exceptions, and activity that needs investigation.

## Why SoD is an IAM concern

Conflicting access is often assembled across systems rather than granted as one obviously dangerous permission. A person may acquire access through a job role, a project group, a temporary elevation, and a separate application account. Nested groups, inherited permissions, delegated administration, and cloud policies can make the effective access difficult to see.

A reliable assessment therefore looks beyond role names. It asks what an identity can actually do, in which systems and environments, under what conditions, and in combination with what other access.

SoD is useful for reducing risks such as:

- Unauthorized or unreviewed transactions
- Fraud or concealment of inappropriate changes
- Accidental changes to sensitive data or systems
- Excessive administrative power concentrated in one account
- Weak accountability when the same identity performs and approves an action

SoD does not replace least privilege, strong authentication, monitoring, or incident response. It is one part of a broader access-control strategy.

## Common SoD conflicts in IAM

The right conflict rules depend on the organization’s processes and risk tolerance. Typical examples include:

| Workflow | Potentially conflicting capabilities | Why the combination matters |
|---|---|---|
| Payments | Create or modify a payee; approve or release payment | One identity could prepare and authorize a transaction. |
| User administration | Request or provision access; approve the same access request | The requester or administrator could grant access without independent review. |
| Software delivery | Change source or build configuration; approve and deploy to production | A change could bypass review before reaching a sensitive environment. |
| Security logging | Administer a system; alter or delete its audit records | An administrator might be able to obscure evidence of actions. |
| Cloud administration | Create privileged identities or policies; independently review those assignments | The same identity could grant powerful access and validate its own work. |
| Data governance | Modify sensitive records; approve or certify those changes | A single actor may be able to make and legitimize a consequential change. |

These are prompts for analysis, not universal rules. For instance, approving a change may be safe when the approver cannot alter the change and a separate deployment control enforces review. Conversely, a permission labeled “read-only” may still be sensitive if it exposes credentials, regulated information, or recovery details.

## How to assess segregation of duties in IAM

A useful assessment combines business context with technical evidence. The following process can be applied to a particular application, workflow, or organization-wide access model.

### 1. Define scope and risk

Identify the systems, processes, environments, and identity types in scope. Prioritize high-impact workflows, such as financial transactions, production changes, identity administration, and access to sensitive data.

Clarify the outcomes you want to prevent. “Separate administration” is too broad on its own; a more useful objective is “an individual must not be able to create and approve the same payment.” Document assumptions, accountable process owners, and any applicable internal or external requirements. Avoid treating a generic rule set as a substitute for understanding the actual workflow.

### 2. Map actions to identities and permissions

For each workflow, document the actions that matter and who or what can perform them. Include relevant permissions, groups, roles, entitlements, delegated access, and approval steps. Map effective access—not only direct assignments—by accounting for nested groups, inheritance, and other access paths supported by the systems in scope.

A simple action map might look like this:

| Action | Example permission source | Identity or role |
|---|---|---|
| Submit a payment | Finance application entitlement | Payment preparer |
| Approve a payment | Finance application entitlement | Payment approver |
| Add a payee | Vendor-management role | Vendor administrator |
| Review access | IAM governance role | Access reviewer |

This map helps reveal when different paths lead to the same effective capability. It also helps distinguish a role’s label from what it can actually do.

### 3. Define incompatible combinations

Write down which actions must not be held or performed by the same identity, and why. Specify the relevant scope: the same transaction, account, system, environment, or time period. A rule that says “preparer and approver must differ for the same payment” is more actionable than a general prohibition on combining finance roles.

Not every pair of permissions is a conflict. Consider whether the combination enables a person to bypass independent review, make and conceal a change, or exercise excessive control over a high-impact process. Record the business owner’s rationale and the severity of each conflict.

### 4. Find and validate effective access

Use access exports, identity directories, application entitlements, cloud policy data, and other authoritative sources to compare assignments against the defined rules. Check both direct access and access inherited through groups or roles. Where practical, validate findings with system owners and test what the permissions allow in a safe environment.

Be careful with stale or incomplete data. An export may omit local accounts, emergency credentials, application-specific roles, or permissions granted outside the central IAM process. Note data gaps rather than treating an incomplete result as proof that no conflict exists.

### 5. Evaluate context and compensating controls

A detected combination is a risk signal, not necessarily proof of misuse. Review whether access is active, whether it applies to the same workflow, and whether a control genuinely limits the risk. For example, separate approval enforced by the application may reduce risk if the system prevents the requester from approving their own transaction and records the decision.

A compensating control should have a clear owner, defined scope, reliable evidence, and a review frequency suited to the risk. A policy document or informal expectation alone may not provide meaningful separation.

### 6. Remediate and document exceptions

Prefer removing or separating conflicting access where practical. If an exception is necessary, document its reason, scope, owner, expiration or review date, and compensating controls. Track remediation to completion and reassess after role, process, or system changes.

## Common failure modes

### Reviewing role names instead of permissions

Roles with different names can grant the same capability, while a single broad role can contain several conflicting actions. Assess the underlying entitlements and effective access paths.

### Ignoring combined access across systems

A workflow may span an identity platform, a business application, and a cloud service. Reviewing each system in isolation can miss a conflict assembled across them. Define the process first, then trace its actions across the systems involved.

### Treating approval as independent when it is not

An approval step is weak if the same person can approve their own request, alter the object being approved, or use another account to bypass the separation. Confirm that the technical workflow enforces the intended independence and records who performed each action.

### Leaving temporary or emergency access out of scope

Temporary elevation, break-glass accounts, and support access can carry powerful permissions. Include them in the assessment, with controls appropriate to their exceptional use. These may include time limits, separate approval where feasible, strong authentication, alerting, and prompt review of recorded activity.

### Assuming service identities cannot create SoD risk

Automation can perform sensitive actions at scale. Assess service accounts, workload identities, and deployment pipelines for excessive or overlapping privileges. Assign ownership, limit permissions to the required tasks, and review credentials and access paths as part of the same governance process.

### Treating exceptions as permanent

A temporary exception can become invisible if it has no expiry or accountable owner. Make exceptions reviewable, time-bounded where possible, and visible in access reporting.

## Proportionate safeguards and security best practices

Use safeguards that match the workflow’s impact and the feasibility of separation. A low-risk internal task may need a different control than a privileged production change or a high-value financial transaction.

- **Separate incompatible roles.** Use role design and access policies to prevent conflicting assignments when the technology supports it. Avoid granting broad administrative access as a shortcut.
- **Enforce independent approval.** Ensure the approver is distinct from the requester or actor for the actions that require separation. The system should enforce this rule rather than relying only on written procedure.
- **Apply least privilege and time limits.** Grant only the access required for a task, and use just-in-time or time-bound elevation where appropriate. Review who can request, approve, and activate privileged access.
- **Monitor sensitive actions.** Preserve audit records for grants, approvals, configuration changes, and use of elevated access. Protect logging from alteration by the same identities being monitored, and investigate relevant exceptions or unexpected activity.
- **Review access regularly and after change.** Set review frequency based on risk and change rate. Reassess when people change roles, systems are integrated, permissions change, or a workflow is redesigned.
- **Govern exceptions explicitly.** Record the business need, scope, owner, compensating measures, and review date. Remove access when the need ends.
- **Test controls.** Confirm that policy enforcement and approval workflows behave as intended, including negative cases such as a user attempting to approve their own request.

## A practical example: production deployment

Suppose a team wants to ensure that no one can introduce and release an unreviewed production change. Start by mapping the workflow: a developer submits code, a reviewer approves it, and a deployment identity releases an approved build. Then examine the access paths for each action.

Potential conflicts include a developer who can change code and approve their own change, or an administrator who can alter the pipeline’s review requirements and deploy directly. Safeguards might include required peer review, protected production credentials, restricted pipeline administration, and logs that capture approval and deployment events. The team should verify that emergency deployment procedures are also recorded and reviewed.

The goal is not necessarily to give every step to a different person in every circumstance. It is to prevent a single identity from silently bypassing the control objective, while providing an accountable path for urgent work.

## FAQ

### Is segregation of duties the same as least privilege?

No. Least privilege limits access to what an identity needs. Segregation of duties separates incompatible capabilities or actions. They work together: least privilege reduces excess access, while SoD addresses combinations that undermine independent control.

### Does every task require two people?

No. SoD applies where the risk and workflow justify separation. Requiring multiple people for every action can add friction without improving control. Define specific conflicts and choose safeguards proportionate to their impact.

### What should we do when a small team cannot fully separate duties?

Document the constraint and assess the risk. Consider narrower permissions, time-bound elevation, independent review of completed actions, protected logs, or approval by an accountable person outside the immediate team. Confirm that the compensating control is practical and produces evidence.

### How often should access conflicts be reviewed?

There is no single interval that fits every environment. Set review timing based on risk, how quickly access changes, and the organization’s obligations. Also reassess after material changes to roles, systems, workflows, or access policies.

### Should service accounts be included in SoD reviews?

Yes. Automation identities can hold permissions that create or approve changes, administer systems, or access sensitive data. Include their owners, effective permissions, purpose, and activity in the assessment.

## Conclusion

Segregation of duties in IAM is most effective when it starts with real workflows and actions, not a generic list of role names. Map effective access across systems, define conflicts in context, validate findings, and distinguish genuine risk from combinations that are controlled elsewhere. Then apply proportionate safeguards—such as separation, independent approval, limited elevation, monitoring, and time-bound exceptions—and verify that they work.

Treat SoD as an ongoing part of identity and access management. Changes in teams, applications, automation, and business processes can create new access combinations, so clear ownership and regular reassessment are essential to keeping those controls useful.
