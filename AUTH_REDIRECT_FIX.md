# Warranted recovery redirect — required hosted configuration

## Correct project

Supabase project: `gvtgdaijmzufpqtlrzjx` (**Warranted**, not QueueDesk).

Open: https://supabase.com/dashboard/project/gvtgdaijmzufpqtlrzjx/auth/url-configuration

Set:
- **Site URL:** `https://warranted-two.vercel.app`
- **Redirect URLs:** explicitly add `https://warranted-two.vercel.app/**` (or both `https://warranted-two.vercel.app/` and `https://warranted-two.vercel.app/?flow=password-recovery`).
- Remove an incorrectly configured QueueDesk URL from this **Warranted** project's Site URL and unused redirect list, if present. Do not edit the real QueueDesk project.
- Save settings.

## Recovery email template

Open https://supabase.com/dashboard/project/gvtgdaijmzufpqtlrzjx/auth/templates and inspect the **Reset Password / Recovery** template.

Use the Supabase-generated per-message verification link, `{{ .ConfirmationURL }}`, in its clickable link. **Do not** hardcode QueueDesk, use `{{ .SiteURL }}` for the recovery link, or put a fixed redirect in the template. If the template contains a legacy app URL, replace it with the proper confirmation link.

A minimal safe link element is:
```html
<a href="{{ .ConfirmationURL }}">Reset your Warranted password</a>
```

Do not send reset tokens directly in messages to collaborators.

## Email delivery

Open https://supabase.com/dashboard/project/gvtgdaijmzufpqtlrzjx/auth/smtp

Supabase's default SMTP normally restricts delivery to organization-authorized email addresses. For the public pilot configure a verified custom SMTP sender on the Warranted project. Keep email confirmation enabled.

## Fresh end-to-end test

1. From `https://warranted-two.vercel.app`, select **Forgot password?** and request a reset for an existing test account whose mailbox you control.
2. Open **the new email**, not an older queuedesk-link email; hover over the button and confirm its Supabase verification URL contains a Warranted redirect target.
3. Click the link. The browser must land at `https://warranted-two.vercel.app/?flow=password-recovery` and show **Choose a new password**.
4. Save a new password, then sign in with the new one. Confirm the previous password no longer works.
5. Test invalid/expired links: they must show a recovery retry path, not expose a vault.
6. Test signup and confirmation with a separate authorized email address.
7. Verify a signed-in user can access only their own files.

## Deployment caveat

This repository is not linked to automatic Vercel Git deployment. Changes must also be deployed to the **warranted** Vercel project.

**What was changed in GitHub:** Warranted client sends a fixed Warranted-specific recovery URL, recognizes the reset callback, and handles invalid links without treating them as normal sign-ins.

**What source control cannot change:** Supabase hosted Auth Site URL, allowed redirect list, custom email template, and SMTP credentials. These must be confirmed in the Supabase dashboard.

Sources:
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/guides/auth/passwords
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/guides/auth/auth-smtp
