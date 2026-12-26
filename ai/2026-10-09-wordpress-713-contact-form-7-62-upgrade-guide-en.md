---
title: "WordPress 7.1.3 + Contact Form 7 6.2 Upgrade Guide"
lang: en
slug: 2026-10-09-wordpress-713-contact-form-7-62-upgrade-guide-en
published: 2026-10-09
html_url: https://yaohehe.github.io/2026-10-09-wordpress-713-contact-form-7-62-upgrade-guide-en.html
kind: affiliate
tags: [ops, security]
has_affiliate_links: true
translation_html_url: https://yaohehe.github.io/2026-10-09-wordpress-713-contact-form-7-62-5.html
---

If your [WordPress](https://yaohehe.github.io/site runs a contact form, treat this release as a rehearsal, not a routine update. I tested two sites through 6.1.7 to 6.2 to 6.2.1 and hit all three failure modes I was watching for: the form vanishing from the front end, notification mail landing in a spam folder, and nowhere at all to look up who actually submitted it. Here's what Contact Form 7 6.2 actually changed, which step breaks outright, and how a business site turns its form into an intake channel that keeps the lead instead of mailing it into the void.

The short version: 6.2 is a floor-raising major release, not a patch. Minimum PHP moves from 7.4 to 8.3, minimum [WordPress]( from 6.7 to 7.1, and for the first time the plugin bundles its own Composer dependencies. That last part changes the old answer to "what happens if I don't meet the minimum." [WordPress]( used to block incompatible updates up front. Now that the plugin carries its own dependencies, there are more cases it can't block.

Affiliate disclosure: the [Amazon](https://www.amazon.com/?tag=techpassive-20) links below are affiliate links. I earn a commission if you buy through them, at no extra cost to you. It does not change what I recommend.

## ⏳ TL;DR if you read one section

Three things, in this order, and nothing breaks:

1. **Check the real PHP version before touching the plugin.** Tools → Site Health → Info → Server shows the version actually serving your site, not whatever the hosting panel defaults to. Below 8.3, do not update. Stay on 6.1.7.

2. **If you land on 6.2.0, get to 6.2.1 immediately.** 6.2.0 has two confirmed front-end fatal errors. 6.2.1 fixes the more damaging one.

3. **Install Flamingo now so submissions get stored.** Contact Form 7 saves nothing to the database by default. If the mail fails, the lead is gone. Flamingo is free and by the same author as CF7.

The two desk items at the end (a video meeting webcam and a monitor) have only a loose tie to this topic. They are there for people who follow up on leads, nothing more.

## Where the floor comes from: PHP 8.3 and [WordPress](https://yaohehe.github.io/7.1

Contact Form 7 revised its support policy in December 2025. The rule is simple: the plugin's minimum PHP version follows the PHP version recommended by the latest major [WordPress]( release. [WordPress]( now recommends PHP 8.3, so CF7 moved to 8.3.

This floor is **enforced in code**, via a platform check inside the Composer dependencies the plugin now bundles. In other words, the compatibility decision happens at plugin load time, not at the update button.

| Requirement | 6.1.7 and earlier | 6.2 onward |
|---|---|---|
| Minimum PHP | 7.4 | 8.3 |
| Minimum [WordPress]( | 6.7 | 7.1 |
| Bundled Composer dependencies | None | Yes (platform check enforced) |
| Active installations | 10+ million | 10+ million |

The dividing line is clear: **on a site below PHP 8.3, [WordPress](https://yaohehe.github.io/marks the 6.2 update as unavailable**, the button reads something like "this update doesn't work with your version of PHP", and your site stays on 6.1.7 with working forms. That is the expected path, not a problem. What you actually need to watch are the two cases [WordPress]( cannot intercept.

## The five changes to handle before upgrading

### Change one: bundled Composer dependencies collide with a root-level autoloader

6.2 ships its own dependencies: SWV v2.0.7, FormDataTree v2.0.7, and Rock Lobster's PHP function library v1.0.6. They are loaded by resolving the autoloader through a relative path.

If your [WordPress]( **root directory contains its own vendor/autoload.php** — common on sites built with a modern PHP toolchain — PHP can load the site's autoloader instead of the plugin's. The plugin then can't find its own classes and the front end goes white. The error log says:

```
Class "RockLobsterInc\Swv\CompositeRule" not found
```

This was reported to the support forum on 6 October 2026. Version 6.2.1 changes the path to an absolute one, which fixes it. **The handling is simple: if you see this error, upgrade to 6.2.1 rather than debugging 6.2.0.**

### Change two: the SWV 2 npm scope was renamed

If you wrote custom client-side validation, this one lands on you. The npm scope moved from @contactable to @rocklobsterinc, and SWV 2 was redesigned into a lean collection of validation rules with things like middleware dropped.

The blast radius: any build script with the old package name hardcoded will fail at install time. Sites that only use the form out of the box will not notice this at all.

### Change three: the deprecated includes/shortcodes.php was dropped

The old file is gone. If your child theme or custom plugin has a require pointing at it, you get a file-not-found fatal. Remove the require. The shortcode itself goes through a public API and is unaffected.

### Change four: the REST API now varies status codes by login state

6.2 makes the feedback endpoint return an appropriate status code depending on whether the requester is logged in. On its own this is a bug fix, but it matters **if your front end has custom logic**: if your code branches on a specific status code, logged-out visitors will take a different path after the upgrade. Walking one submission in the logged-in state and one in the logged-out state is the only real acceptance test for this change.

### Change five: two new action hooks

6.2 adds wpcf7_dashboard_setup and wpcf7_manage_custom_column, and adds "exit if accessed directly" logic to the top of every PHP file. The hooks matter only if you build custom admin pages or list columns. It also swaps wp_check_invalid_utf8() for wp_scrub_utf8() and adds readonly plus type declarations to object properties. Those three are core adaptations and behavior does not change.

## Troubleshooting: error one, mixed PHP across a multisite

This was the sneakiest failure in my testing.

On a multisite network the plugin is installed once and shared by every site. [WordPress](https://yaohehe.github.io/checks the **main site's** PHP version. If the main site runs 8.3, the update is allowed through. But a subdomain still configured to an older PHP loads those same 6.2 files and hits a fatal error.

The signature — the main site's form works perfectly while one subdomain's front end is completely dead and the admin will not load either.

Why it goes unnoticed — panels like Plesk let you set PHP per domain or subdomain, so a network drifts across two or three versions without anyone noticing.

The fix — before updating, check the PHP version for every domain and subdomain in the network, not just the main site.

```
# main site
wp eval 'echo PHP_VERSION, "\n";'
wp site list --field=url
```

If a subdomain is on old PHP, move it to 8.3 first, then update the plugin. The order cannot be reversed.

## Troubleshooting: error two, 404 and 415 on the REST path

The second high-frequency failure is a form that spins forever or reports a missing route. Nearly all of these come out of one endpoint: /wp-json/contact-form-7/v1/contact-forms//feedback.

**rest_no_route (HTTP 404)** means [WordPress](https://yaohehe.github.io/cannot match the route. Work through the list: is the plugin active, is the REST API enabled, are you using the numeric form ID rather than the shortcode hash, is there a stray double slash in the URL, is the method POST, and is a security plugin blocking the CF7 namespace.

**wpcf7_unsupported_media_type (HTTP 415)** means CF7 does not accept the payload format. The usual cause is sending a JSON body to the feedback endpoint, or setting the multipart boundary by hand. Send a real FormData object and let the runtime set the Content-Type boundary.

**wpcf7_unit_tag_not_found (HTTP 400)** means the request carries no unit tag CF7 recognizes. The format is wpcf7-f{formId}-o1, and it comes from the HTML CF7 rendered. Fully headless front ends are the ones that forget it.

**One counter-intive trap** — if a translation plugin injects a language prefix into URLs, it will build /wp-json/es/contact-form-7/v1/... — and [WordPress](https://yaohehe.github.io/core never registers REST routes with a language prefix, so that is **always** a 404. Filtering rest_url or rest_request_before_callbacks on the PHP side does nothing here, because the broken URL is assembled client-side in JavaScript. The workaround is to intercept fetch in a child theme and strip the two-letter segment right after /wp-json/. It must go in a **child theme**, since a parent theme file gets overwritten on update.

## Troubleshooting: error three, bounce codes show where leads went

This is the most overlooked category and by far the most expensive. A mail_sent status from CF7 only means the application finished its work. **It does not mean the message reached the inbox.** You need the bounce code:

| Bounce code | Meaning | Action |
|---|---|---|
| 550 5.7.26 | Sender is unauthenticated | Fix SPF, DKIM, DMARC |
| 550 5.1.1 | Recipient mailbox does not exist | Correct the To address |
| 550 5.7.1 | Blocked as spam or by policy | Check From, content, and whether the site was compromised |
| 535 5.7.8 | Wrong username or password | Re-enter credentials or switch to OAuth |
| 535 5.7.139 | Tenant has SMTP sign-in disabled | Enable it, or move to OAuth |

Three causes come up repeatedly.

**The From domain does not match.** CF7 will not let you send as the visitor's address; a site cannot send as your visitor's Gmail. Put a shared inbox in To, a real address on your own domain in From (something like forms@yourdomain.com), and the visitor's address in Reply-To.

**The host blocks SMTP ports.** [DigitalOcean](https://m.do.co/c/ef5f58bd38d2) blocks ports 25, 465, and 587 on all Droplets, and some other clouds restrict port 25. Use an email API over HTTPS instead.

**The mail provider is pulling password logins.** Microsoft 365 disables basic-auth SMTP by default at the end of December 2026, and Google Workspace stopped accepting password-only SMTP back in 2025. Both need OAuth, or an app password with two-step verification on.

On provider choice, Brevo's free tier allows 300 emails a day (about 9,000 a month) and its Starter plan starts at $9/month for 5,000 emails. SMTP2GO runs about 1,000 a month on its entry tier, and [Amazon](https://www.amazon.com/?tag=techpassive-20) SES bills roughly $0.10 per 1,000 emails, which makes it the cheapest option once you are past the first 12 months. Treat these as directional figures and check each pricing page, since this space changes often.

## Industry application: turn the form into an intake channel that keeps leads

Technical side done. Here is why this layer matters for a business site.

CF7 has a design flaw that bites hard: **it does not store submissions in your database by default.** The notification email is the only copy of the lead. If the mail bounces, gets archived, or lands in spam, the lead is gone permanently. Plenty of small and mid-sized sites run a "Contact us" page with no idea whether anyone ever filled it in.

Three fixes, in recommended order.

**Store to the database.** Flamingo is free and written by the same author as CF7, which makes it the least painful option. CFDB7 also works and can export CSV. After installing, do one real submission and confirm the record shows up in the admin.

**Add a second channel.** Mail delivery is unreliable, so a webhook or a custom hook can serve as a redundant path for the same event.

**Make submissions observable.** At minimum log a submission timestamp and the form ID, so you can answer "did anyone actually fill this in?" That also helps with privacy compliance, since form data is personal data and needs a defined retention period.

What I settled on after testing this: name, email, and a one-line description of what they need. Nothing else. Fewer fields convert better and leave you with less personal data to clean up. Page load time is worth a look too, since both extra fields and anti-spam plugins slow down first paint.

## Desk items

Neither of these has a direct relationship to the form itself. I picked them for the "a lead just came in, now follow up" scenario.

👉 [Check Logitech Brio 500 on Amazon>>](https://www.amazon.com/dp/B07W5JKKFJ?tag=techpassive-20)

👉 [Check Dell U2723QE on Amazon>>](https://www.amazon.com/dp/B09TRW57WB?tag=techpassive-20)

Prices move over time, so treat the listing page as the source of truth.

## The pre- and post-upgrade checklist

**Before updating**

- Tools → Site Health → Info → Server, confirm PHP ≥ 8.3
- On multisite, check the PHP version of every subdomain separately
- Back up the database and wp-content/plugins
- Export your existing form configurations (available from the Contact Forms menu)

**After updating**

- If you are on 6.2.0, confirm 6.2.1 is available to you
- Submit every form once: one logged in, one logged out
- Check the page source to confirm no caching or script-delay plugin stripped the CF7 JavaScript
- Confirm no new 5xx codes show up in the mail log
- Confirm the test submission is visible in Flamingo

## Wrapping up and next steps

Contact Form 7 6.2 is a genuine floor raise: PHP 8.3, [WordPress](https://yaohehe.github.io/7.1, bundled Composer dependencies. Run the two error checks above and the great majority of upgrade accidents — the mismatched multisite and the self-hosted vendor directory — disappear.

One industry signal is worth recording. The CF7 author confirmed at WordCamp Asia 2026 that **6.2 is the last major release**, after which the plugin enters feature freeze and only receives bug and security fixes. If your site depends on it as a primary intake channel, start evaluating alternatives now; the successor project is not expected until 2028. WPForms Lite ships a CF7 form importer, so you can export what you have today and evaluate without committing to a switch.

If you want to keep going, these three sit well alongside this one on the site: for the database layer, [cutting a WordPress query from 32 seconds to 180 ms](https://yaohehe.github.io/2026-09-26-wordpress-32-180.html); for mail deliverability and DNS records, [why WooCommerce order emails never arrive](https://yaohehe.github.io/2026-09-28-woocommerce-111-wordpress-71-wp_mail-spfdkimdmarc-.html); and for the autoload audit methodology, [the autoload SQL everyone has been copying is wrong](https://yaohehe.github.io/2026-10-07-wordpress-713-autoload-sql-66.html).
