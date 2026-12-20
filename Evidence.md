# ONPay — Evidence Documentation

This document explains how ONPay implementation evidence is organized, what each evidence area is intended to demonstrate, and how to prepare evidence for project reviews, demonstrations, and evaluation.

> **Evidence integrity:** A folder name or feature description does not prove that a feature passed testing. Add screenshots, recordings, logs, or test reports only after capturing them from the actual application. Mark items as *Pending* until the corresponding evidence has been collected and reviewed.

---

## 1. Purpose

The `*_evidence/` directories in the ONPay repository provide a structured location for supporting material related to:

- Core application functionality.
- Misuse detection and user safety.
- Administrative and support workflows.
- Exchange analytics and reporting.
- Security controls.
- Accessibility.
- Role-based portals.

Evidence should make it easy for a reviewer to understand **what was tested, how it was tested, what result was observed, and where the supporting artifact is stored**.

---

## 2. Evidence Directory Structure

The following directories are visible under `Landing Page/` in the repository:

```text
Landing Page/
│
├── final_core_completion_evidence/
├── misuse_detection_evidence/
├── onpay_admin_support_evidence/
├── r3_exchange_analytics_evidence/
├── r4_security_evidence/
├── r5_accessibility_evidence/
└── role_portals_evidence/
```

### Directory purpose

| Directory | Intended evidence |
|---|---|
| `final_core_completion_evidence/` | Main user journeys, core screens, request creation, matching, exchange tracking, and completion. |
| `misuse_detection_evidence/` | Misuse-related scenarios, detection results, warnings, blocked actions, and moderation outcomes. |
| `onpay_admin_support_evidence/` | Support tickets, admin views, moderation actions, and issue-resolution workflows. |
| `r3_exchange_analytics_evidence/` | Exchange statistics, analytics views, transaction summaries, and report exports. |
| `r4_security_evidence/` | Authentication, authorization, session handling, rate limits, input validation, and security checks. |
| `r5_accessibility_evidence/` | Keyboard navigation, labels, focus visibility, responsive usability, contrast, and accessibility checks. |
| `role_portals_evidence/` | Screens and workflows available to different roles, such as student, moderator, and administrator. |

---

## 3. Evidence Capture Standard

For each feature or test scenario, record the following information:

| Field | What to record |
|---|---|
| Evidence ID | A unique identifier, such as `CORE-001` or `SEC-002`. |
| Requirement / feature | The feature or requirement being demonstrated. |
| Test scenario | The action or condition being tested. |
| Preconditions | Required account role, data, environment, and configuration. |
| Steps performed | Short, repeatable steps used to perform the test. |
| Expected result | What the application should do. |
| Actual result | What was observed during the test. |
| Status | Pass, Fail, Blocked, or Pending. |
| Artifact | Screenshot, video, log, or test report filename. |
| Test date | Date the evidence was captured. |
| Environment | Local, staging, or production. |

### Recommended status values

- **Pass** — The observed result matches the expected result.
- **Fail** — The observed result does not match the expected result.
- **Blocked** — The test could not be completed because a dependency or environment issue prevented it.
- **Pending** — Evidence has not yet been collected or reviewed.
- **Not applicable** — The scenario does not apply to the tested build; explain why.

Do not mark a test as passed only because its screen exists. Perform the scenario and record the observed result.

---

## 4. Core Feature Evidence

Store the following evidence in `final_core_completion_evidence/`.

| Evidence ID | Feature | Suggested demonstration |
|---|---|---|
| CORE-001 | Application launch | Show the application loading and the main interface. |
| CORE-002 | Email OTP sign-in | Request an OTP, receive the email, enter the code, and show the authentication result. |
| CORE-003 | Session handling | Refresh or revisit the application and record whether the session is restored as expected. |
| CORE-004 | Student profile | Show the profile information and UPI ID configuration. Hide personal details in public evidence. |
| CORE-005 | Live location | Grant location permission and demonstrate the location indicator or map behavior. |
| CORE-006 | Nearby discovery | Demonstrate nearby-user or opportunity discovery with suitable test accounts. |
| CORE-007 | Need Cash request | Create a valid request and show the resulting request state. |
| CORE-008 | Have Cash request | Create a valid offer and show the resulting offer state. |
| CORE-009 | Matching | Demonstrate a match suggestion or request acceptance using two test accounts. |
| CORE-010 | Exchange lifecycle | Show the exchange progressing through the states supported by the current build. |
| CORE-011 | UPI hand-off | Demonstrate the UPI link or QR hand-off without exposing payment credentials. |
| CORE-012 | Dual confirmation | Demonstrate the separate payment and physical cash-handover confirmation steps. |
| CORE-013 | Chat | Show an exchange-related message being sent and received by the intended test participants. |
| CORE-014 | Transaction history | Show the relevant completed, cancelled, or other supported transaction states. |
| CORE-015 | Responsive layout | Capture the desktop interface and the mobile-width interface. |

---

## 5. Misuse Detection Evidence

Store evidence in `misuse_detection_evidence/`.

Capture only scenarios supported by the current implementation. For each scenario, include the input or action, the expected control, the observed result, and any relevant backend log or test output.

Suggested scenarios:

1. Repeated or excessive OTP requests.
2. Incorrect OTP verification attempts.
3. Expired OTP submission.
4. Repeated request submission where an active request should prevent another.
5. Invalid or incomplete request data.
6. Unauthorized access to a protected action.
7. Attempted access to another user's protected information.
8. Suspicious or disallowed user actions handled by the available moderation controls.
9. Blocked-user or removed-listing behavior, where implemented.

Do not use real users' private data. Use test accounts and controlled test inputs.

---

## 6. Admin and Support Evidence

Store evidence in `onpay_admin_support_evidence/`.

Suggested evidence:

- Admin portal access and role restrictions.
- Support ticket creation by a student.
- Support ticket listing and status changes.
- Moderator review of a reported issue.
- User or listing moderation actions, where available.
- Dispute review and resolution workflow, where available.
- Audit information for administrative actions.
- Export or download of support-related information, if supported.

For each administrative action, capture the initial state, the action performed, and the resulting state. Do not expose passwords, session cookies, OTPs, or private student information.

---

## 7. Exchange Analytics Evidence — R3

Store evidence in `r3_exchange_analytics_evidence/`.

Suggested evidence:

| Evidence ID | Area | Suggested artifact |
|---|---|---|
| R3-001 | Analytics overview | Screenshot of the exchange analytics page. |
| R3-002 | Exchange totals | Screenshot showing the displayed exchange totals and selected date/filter range. |
| R3-003 | Exchange status breakdown | Screenshot of the available status categories and their values. |
| R3-004 | Trend reporting | Screenshot of a trend chart with its date range. |
| R3-005 | Filters | Demonstration of an available filter and the resulting data change. |
| R3-006 | Data export | Downloaded report and screenshot of the export action. |
| R3-007 | Export validation | Open the exported file and verify that its columns and records match the selected report. |

Record the data range and test dataset used. Do not present sample or seeded data as real production activity.

---

## 8. Security Evidence — R4

Store evidence in `r4_security_evidence/`.

Suggested security checks:

| Evidence ID | Control | What to demonstrate |
|---|---|---|
| R4-001 | OTP expiry | An expired OTP is rejected. |
| R4-002 | OTP attempt limit | Verification attempts are limited according to backend configuration. |
| R4-003 | OTP resend control | The resend cooldown is enforced. |
| R4-004 | Session protection | Protected API routes require a valid session. |
| R4-005 | Role authorization | A user without the required role cannot access a restricted operation. |
| R4-006 | Input validation | Invalid request data is rejected safely. |
| R4-007 | Rate limiting | Repeated sensitive requests are limited. |
| R4-008 | Database query safety | Relevant code or tests demonstrate parameterized database queries. |
| R4-009 | CORS configuration | Only configured frontend origins are allowed. |
| R4-010 | Secret handling | Confirm secrets are kept in server-side environment configuration and excluded from Git. |

For code-based evidence, include the relevant file path and a short explanation. For runtime evidence, include the request, response status, and sanitized output. Never include actual secrets, bearer tokens, cookies, or OTP values.

---

## 9. Accessibility Evidence — R5

Store evidence in `r5_accessibility_evidence/`.

Suggested checks:

1. Navigate key screens using the keyboard.
2. Verify that interactive controls can receive visible focus.
3. Check that form fields have meaningful labels.
4. Check that buttons and icons have understandable accessible names.
5. Verify that validation messages are understandable.
6. Check text and control contrast.
7. Verify that content remains usable at mobile widths.
8. Check that dialogs and menus can be operated without a mouse.
9. Verify that page sections and headings follow a logical order.
10. Record any known accessibility limitations and planned fixes.

A screenshot alone may not prove keyboard or screen-reader behavior. Use a short recording or a written test log where appropriate.

---

## 10. Role Portal Evidence

Store evidence in `role_portals_evidence/`.

Capture the role-specific screens and verify that each role can access only its permitted operations.

| Role | Suggested evidence |
|---|---|
| Student | Student home, map/discovery, cash requests, chat, transactions, and profile. |
| Moderator | Moderator portal, reports or flagged content, and supported review actions. |
| Administrator | Admin dashboard, analytics, support management, and supported administrative controls. |

If a role or screen is not implemented in the tested build, record it as Pending or Not applicable rather than creating a screenshot that implies completion.

---

## 11. Evidence File Naming

Use consistent filenames so reviewers can identify the requirement and scenario quickly.

Recommended pattern:

```text
<AREA>-<ID>_<short-description>_<environment>_<YYYY-MM-DD>.<extension>
```

Examples:

```text
CORE-002_email-otp-login_local_2026-12-20.png
CORE-009_match-acceptance_local_2026-12-20.mp4
R4-004_protected-route-check_local_2026-12-20.txt
R3-006_exchange-export_staging_2026-12-20.csv
R5-002_keyboard-focus_local_2026-12-20.mp4
```

Use filenames that describe the actual captured artifact. Do not use a `pass` filename for a test that has not passed.

---

## 12. Evidence Register Template

Copy this template into a tracking document or maintain it as a table during testing.

| Evidence ID | Feature / test | Expected result | Actual result | Status | Artifact path | Date / environment |
|---|---|---|---|---|---|---|
| CORE-001 | Application launch | Application loads | Not recorded | Pending | — | — |
| CORE-002 | Email OTP sign-in | Valid OTP signs in | Not recorded | Pending | — | — |
| CORE-007 | Need Cash request | Valid request is created | Not recorded | Pending | — | — |
| CORE-008 | Have Cash request | Valid offer is created | Not recorded | Pending | — | — |
| CORE-009 | Matching | Accepted match is recorded | Not recorded | Pending | — | — |
| CORE-013 | Chat | Message is delivered to intended participant | Not recorded | Pending | — | — |
| R3-006 | Analytics export | Report downloads and opens correctly | Not recorded | Pending | — | — |
| R4-004 | Protected route | Unauthenticated request is denied | Not recorded | Pending | — | — |
| R5-001 | Keyboard navigation | Key controls can be reached and used | Not recorded | Pending | — | — |

Add rows for every requirement and scenario that applies to the current release.

---

## 13. Final Evidence Review Checklist

Before submitting the repository or demonstrating ONPay:

- [ ] Each evidence folder contains artifacts relevant to its stated purpose.
- [ ] Every artifact has a clear filename and evidence ID.
- [ ] Screenshots and recordings show the actual application under test.
- [ ] Test steps and expected results are documented.
- [ ] Actual results are recorded honestly.
- [ ] Failed and blocked tests are not described as passed.
- [ ] Evidence is captured from the correct build and environment.
- [ ] Test accounts and sample data are identified where necessary.
- [ ] OTPs, passwords, tokens, cookies, database URLs, and API secrets are hidden.
- [ ] Personal information is removed or masked.
- [ ] Exported reports open and contain the expected data.
- [ ] Evidence links and file paths resolve correctly.
- [ ] The README and evidence documentation match the current repository structure.

---

## 14. Project Scope and Payment Disclaimer

ONPay is a coordination platform for peer-to-peer physical cash and UPI exchanges. It does not act as a wallet, bank, payment gateway, or payment processor. Participants use their own UPI applications for digital payments and exchange physical cash directly.

Evidence of an ONPay confirmation screen demonstrates that the application recorded a participant's confirmation. It should not be described as independent verification of a bank or UPI transaction unless a separately implemented and verified payment-verification integration exists.

---

## 15. Related Documentation

- `README.md` — project overview, architecture, setup, environment configuration, commands, API overview, and deployment.
- `DESIGN.md` — design-related project notes.
- `evidence.md` — evidence organization, capture guidance, and evaluation checklist.

**Repository:** https://github.com/SairamCodes/ONpay-Hackathon
