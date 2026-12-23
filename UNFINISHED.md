# Unfinished

Things we've talked about and parked, so nothing gets forgotten. Move items here when we park them; tick them off when they're done.

"Zaane" means the main website and its admin (zaane.co/admin). "ZARN" means the product: live ZARN at zaane.co/zarn, licensed ZARN in TEMPLATES/zarn, and its sales pages at zaane.co/products/zarn.

## Leads and CRM

- [ ] **ZARN demo leads also show in live ZARN's CRM.** They land in Zaane admin › Leads as intended, but live ZARN reads the same leads list, so they also appear there with a "new lead" post in its feed. Decide whether they should stay only in Zaane admin.
- [ ] **Campaign tracking.** Record which campaign, ad or link each lead came from (UTM tags), so campaigns can be compared.
- [ ] **Email-gated downloads.** Tools, case studies and docs ask for an email before downloading, and that person becomes a lead. Today Resources downloads are open to anyone.
- [ ] **Docs section** on the Zaane site, managed from Zaane admin.
- [ ] **Demo meeting link.** The ZARN demo form promises a meeting link within 48 hours, sent by hand. Plan: a booking link (Google Calendar appointment schedule, Cal.com or Calendly) on the thank-you screen and in the confirmation email. Waiting on the booking page link.
- [ ] **A test lead post** from 2026-12-23 ("Test Co", zarn-form-test@example.com) may still sit in live ZARN's CRM feed. The lead itself was deleted.
- [ ] **Client guests can read a little more than they see.** The zarn_leads view gives a client guest their own client's stage label, service and owner name. Not shown in the app; fixing it needs a database migration with the Supabase token.

## ZARN sales pages (/products/zarn)

- [ ] **Prices** are "Talk to us" placeholders: src/lib/zarn-site/pricing.ts.
- [ ] **Budget minimums** (₦3,000,000 / $2,000 / £1,600) are guesses: src/lib/zarn-site/qualify.ts.
- [ ] **The old zarn-site folder** (Zaane Projects/zarn-site) is now a duplicate. Edit the pages in zaane.co only.

## ZARN product

- [ ] **zarn.zaane.co subdomain.** Explained, on hold until you say go.
- [ ] **Licensed ZARN** doesn't have the new client guest spaces (invite client, shared files, people) that live ZARN got.
