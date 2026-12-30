# Warranted — Benefits, Limitations and Cost Decisions

**Author:** Toulik Talukder  
**Scope:** Public portfolio pilot, not an enterprise-certified product  
**Live site:** https://warranted-two.vercel.app

## Benefits
- Product-centered purchase, warranty-card and repair-evidence history.
- JPEG/PNG/WebP and short PDF evidence; locally bundled Tesseract.js English OCR and PDF.js; editable OCR suggestions and mandatory human review.
- Supabase account authentication, owner-scoped PostgreSQL rows and private storage; limited administrator account controls.
- File inspection, replacement, deletion and unencrypted JSON export with embedded files.
- Static Vercel frontend and browser-based OCR avoid a continuously running custom application server and per-page paid cloud OCR calls.

## Omitted features: rationale and trade-offs

| Feature not provided | Why it was excluded / consequence |
|---|---|
| SMS OTP or email-based recovery OTP | SMS creates provider/message charges; reliable email delivery needs SMTP configuration and monitoring. The pilot uses five enrolled security questions, any three correct to recover, with five failed submissions causing a 24-hour lock. **This is less secure than an independent factor.** |
| Paid cloud document AI | Per-page billing, vendor dependency and transfer of document content. Local English OCR is inexpensive but less reliable on faded, skewed, stylized, handwritten or complex documents. |
| Semantic/vector retrieval | Embeddings, vector indexing, ranking and maintenance are disproportionate for the current five-product-per-user cap. Model/API usage may add costs. Basic keyword filtering already exists; this is not a claim that ordinary text search is expensive. |
| Advanced full-text / fuzzy / multilingual search | Deferred for MVP scope and testing complexity, not necessarily billing. |
| Unlimited accounts, products and storage | Five-product cap and 10 MiB file limits bound pilot resource usage and free-tier exposure. |
| Scheduled cloud backups and one-click restore | Manual unencrypted JSON export exists. Automated backups require storage, retention policy, key handling and restore testing. |
| Automated email/SMS reminders | Reliable scheduling, sender setup, delivery tracking and possible per-message fees are out of scope. |
| End-to-end encryption | Not implemented. Ordinary users and the in-app administrator are restricted by owner-scoped policies, but privileged infrastructure operators can access unencrypted content. Client-side encryption requires secure key management and recovery design. |
| Native mobile apps / offline synchronization | Responsive web only; backend actions require internet. Native releases and conflict-free offline sync add maintenance complexity. |
| Enterprise monitoring, security certification and SLAs | No guaranteed uptime, incident response, penetration-test certification or enterprise-grade audit trail. These require additional operating costs and governance. |

## Security limitations
- Knowledge-based recovery (three correct of five questions) is a usability/security compromise, **not MFA**. Answers may be guessed or researched. No individual answer correctness is disclosed; recovery lockout is enforced server-side.
- Signup may still require email confirmation if configured in Supabase. Avoiding email-based password recovery does not eliminate SMTP dependencies for public signup.
- No end-to-end encryption or absolute infrastructure-admin inaccessibility.
- Exports are unencrypted and require careful local handling.

## OCR limitations
English OCR and regex-based field mapping can miss invoice number, purchase date, merchant, amount and item name. Image quality, thermal fading, handwriting, table layout, non-English text and ambiguous totals are known sources of error. Retry with higher contrast and manually compare every extracted value against the original before saving. The latest OCR improvements still require representative real-invoice validation; **no benchmark accuracy is claimed**.

## Cost philosophy
The architecture favors static hosting, local OCR, managed authentication/database/storage and strict resource limits. This minimizes routine infrastructure and API charges, but does **not** guarantee zero lifetime cost. Several exclusions are driven by pilot scope and complexity rather than billing alone.

## What commercial readiness would require
Independent authentication factors/passkeys, stronger recovery protections, tested backup/restore, privacy and retention policies, real-invoice OCR benchmarking, monitoring and alerting, rate/abuse controls, cross-device accessibility testing, security review and verified deployment/rollback.

## Evidence and release status
This document is a transparent scope statement based on the project repository, not a formal security audit or claim that final end-to-end tests have passed. Final production release remains subject to verification.
