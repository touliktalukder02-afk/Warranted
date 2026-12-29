# Warranted

[Open Warranted](https://warranted-two.vercel.app)

A personal vault for purchase invoices, warranty cards and repair records. OCR runs in the browser. Supabase handles authentication, owner-scoped records and private storage.

## Deployment

Import the repository root into Vercel. The checked-in client runs as a static site from web. Keep service credentials out of the frontend. The production origin is included in warranted-access. Update this allowlist if moving to another domain. Keep preview domains excluded. Never run the sandbox SQL on the live project.

## Start on Windows

1. Close any older Warranted server window with Ctrl+C. Extract the entire ZIP into a new folder under Projects by me. Keep your old copy separate.
2. Double-click **START.cmd** inside Warranted. It needs Python 3.10 or newer. Leave the terminal open. If the browser does not open, visit http://127.0.0.1:8765/ in Edge or Chrome. Hard refresh with Ctrl+F5 if you still see a footer sign-out button. Avoid opening index.html directly.
3. Use your existing Warranted email and password. If already signed in and unsure of the old password, use **Account → Change password** before signing out. Each password field has an eye button. Type the same new password twice, then press Update password. Wait for confirmation. No old password was changed by this release.
4. **Sign out** stays in the top navigation. Each screen opens separately. Use Vault to return. Signing out clears the current browser session. If offline, local removal cannot guarantee immediate server revocation.
5. Press Ctrl+C in the terminal after signing out. Closing the server alone leaves the browser session stored.

The app is connected to the existing Warranted project. It needs internet for account and storage actions. No npm install, API key entry, SQL setup or hosting is required to run the supplied client. Alternative start command on Linux or macOS is `python3 serve.py` in this directory.

## Try a bill

- Add product → Upload file, Take photo, Paste image, drop files or press Ctrl+V. On an empty vault you can start from the upload panel. Copy image pixels or a screenshot. If clipboard permission is denied, use Ctrl+V or upload the saved image. Text paste in fields still works.
- Use tests/synthetic-invoice.png for a first scan. Expect B12345, 11 May 2026, Television and ₹14,999. The sample PDF omits the item. No cloud OCR API is used. English OCR and PDF.js run in the browser.
- Use View under the thumbnail to enlarge it. Check recognized text, retry with higher contrast if needed, then correct the fields. Scanning suggests values for empty fields. Rescanning can replace generated values and raw OCR text. Compare e-way bills with the actual purchase invoice. Transport dates may differ from purchase dates.
- Provide the bill number, purchase date and product name or serial number. The serial serves as the display name if there is no name. Buyer name, seller, cost and warranty expiry can be left blank. Check the human review box last. Editing clears the check. You can also save a manual product and add its documents later.
- Open a product for Edit product, Bill, Warranty card, Repair or Other. Each repair has a date and a description for service details, invoice number and cost. Add as many separate repair events as needed. Open file, download, edit or replace a document from that product. Editing the purchase fields is separate from replacing an attachment. Deletion asks for confirmation.
- Five products per user. Each attachment may be one PDF with up to three pages or up to three JPEG, PNG or WebP images. 10 MiB per file and saved attachment. Single photos default to original bytes, which can include location metadata. Multiple photos become one lossy JPEG in selection order. Keep original paper and digital copies. Convert HEIC to JPEG before upload.
- Account → Export my records and files downloads a private, unencrypted JSON snapshot with embedded files. Large exports use browser memory. Run `py unpack.py Warranted-records.json` beside a downloaded snapshot to extract a new folder. This is a local backup, without automatic cloud restore.

## Public pilot accounts and administration

Warranted is a **publicly accessible pilot** created by **Toulik Talukder**. Visitors can open the website and choose **Create a free account** without requesting an invitation code. Each person uses their own email and password. Public signup does not grant access to another person's documents: database and private storage policies remain owner-scoped.

The **Admin** screen is restricted to accounts listed in `warranted_admins`. It shows registered users' email addresses, their verification and disabled status, and controls to disable or re-enable an account. A disabled account remains in the database but cannot access its records or attachments, including with an existing login session. Existing user records and documents are never deleted by this action. An administrator cannot disable their own account from the web UI.

The sign-in screen includes **Forgot password?**. Users request a password-reset link by email, select a new password on their return to Warranted, and sign in again. The app cannot recover a password from an email address alone; email ownership must be verified.

**Supabase dashboard configuration is required:** Warranted's password reset now explicitly sends `redirectTo: https://warranted-two.vercel.app/?flow=password-recovery`. A recovery email that opens QueueDesk is evidence that Supabase's Site URL, allowed redirects, or custom Recovery email template is still pointing to the wrong app. Supabase may fall back to the Site URL if the intended redirect is not allowed. Follow [AUTH_REDIRECT_FIX.md](AUTH_REDIRECT_FIX.md) to set the Warranted Site URL and allowlist, verify the recovery template uses `{{ .ConfirmationURL }}`, and test a freshly requested email. Older email links cannot be repaired retroactively. **Those hosted dashboard settings are not changed by a GitHub push or a Vercel deployment.** Custom SMTP is required for emails to non-team recipients on hosted Supabase. <https://supabase.com/docs/guides/auth/auth-smtp>.

This is a static site deployed on Vercel with the existing Supabase project. Warranted and DataDoctor were deployed using Vercel's direct-file deployment API; GitHub auto-deploys are not yet connected. Future pushes to GitHub alone will **not** update production until that integration is configured or a new direct deployment is made.

A connection failure may mean the project is paused or the device is offline. Keep the draft open. Check the Warranted project in Supabase and restore it there if paused. Retry connection. If interrupted during save, verify the vault in a second tab before retrying. Refreshing loses unsaved work.

## Phone testing before hosting

The layout is responsive. The local server binds only to the device running Python. A phone cannot open the laptop's loopback address directly. For Android Chrome over USB, enable USB debugging on a trusted computer, connect the phone, use Chrome's chrome://inspect/#devices port forwarding from 8765 to 127.0.0.1:8765, then open http://localhost:8765/ in phone Chrome. Disconnect and disable debugging after testing. Alternatively run serve.py locally on a phone with Python. A normal remote phone URL needs future HTTPS hosting. The camera picker depends on the device and browser.

## Source and testing

- web contains the ready client, bundled Supabase SDK, Tesseract.js, English model and PDF.js. client.js at the project root is the SDK entry point. serve.py serves only web. Third-party notices are in licenses and the bundled engine folders.
- With Node 22+ use `npm ci`, `npm run build` and `npm test`. Tests use an in-memory PostgreSQL database with synthetic users and simulated storage metadata.
- For offline browser integration tests, install Python Playwright and its Chromium browser, then run `python tests/browser.py`. Set BROWSER to an alternative Chromium executable if needed. Network calls are intercepted. The simulated outage intentionally produces failed request logs.
- backend contains a functional reconstruction of the base tables and policies, the applied hardening and save migrations, and source for the warranted-access Edge Function. **Do not rerun SQL on the connected project.** For an empty disposable Supabase sandbox the order is base.sql, hardening.sql, trigger-fresh-only.sql, save.sql. Use a verified test user UUID to seed the sandbox admin table as project owner. Deploy backend/index.ts under warranted-access with gateway JWT verification disabled for invitation redemption. Admin actions verify the JWT and role inside the function. Keep service credentials only in Supabase. For another sandbox update the URL, publishable key, storage key fallback, usage link and server CSP. Adjust the allowed origins before any future hosting.
- Keep the audit private. Exclude it, personal photos, exports, local secrets and real user information from any public repository.

## Invoice table update

Use the same Windows launcher after extracting this version into a fresh directory. Existing cloud records stay as saved. Scan the original document again to use the improved suggestions. For existing products, use Edit product to correct the amount and other purchase details. Replacing a file alone leaves purchase details unchanged.

The parser prefers an explicitly labelled final bill amount over the total of payment receipts. When recognized, line items and payment details are suggested in editable Notes. If multiple invoice references appear in the payment table, choose one or the combined reference after checking the document. A placeholder year such as 20XX requires manual entry. A contrast retry retains the previous text if it detected more fields. These are suggestions and should always be checked before saving.

## Thermal receipt update

Small, narrow receipt images are enlarged for OCR while the saved original remains unchanged by this step. Automatic scanning now reads common restaurant item rows, customer labels, invoice punctuation and total invoice value. PAY can suggest a missing amount when there is no paid or due breakdown. Check it against the printed total. Mixed totals are flagged. Verify the merchant name on thermal receipts, particularly when the logo or lettering is stylized. Use the original photo beside the fields on desktop or above them on mobile. Tap the image to enlarge it. Corrections to existing saved records still require Edit product.
