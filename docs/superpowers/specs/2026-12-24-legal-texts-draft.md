# Draft for the owner: legal texts once the web is on the hosted service

Nothing here is published. `site/privacy.html`, `site/terms.html` and
`site/dpa.html` still describe the service without Google sign-in, and that is
right until `GOOGLE_CLIENT_ID` is set on the hosted server. The terms promise
admins 30 days' notice of a change that matters, and the DPA 30 days' notice of
a new sub-processor, so publish and announce first, then turn it on.

## Privacy policy

*Technical data*, add: "If you sign in with Google: the identifier Google gives
your account. We get your email from Google at each sign-in and don't use
anything else."

*Who else handles it*, add a row: "Google | Signing in with Google, if your
company turns it on | United States" and one for the mail provider, once chosen:
"… | Emails to companies that use Logbook without Slack | …".

*How long we keep it*, replace the item on uninstalling with:
"When the app is uninstalled, the bot token is removed at once and the
workspace's data is deleted 30 days later. Installing again within those 30 days
restores it. If an admin chose to keep the data without Slack, it stays until an
admin deletes it, or until nobody has signed in for 365 days."

## Terms

*Ending*, replace the first item with: "You can stop at any time. Uninstalling
the app deletes your data 30 days later, or earlier if you ask. If your admin
chose to keep the data without Slack, delete it in Settings on the web instead."

*Who may use it*, add: "A workspace without Slack belongs to the company whose
Google Workspace domain it was started with."

## DPA

*Sub-processors*, add the mail provider once chosen. Google acts as your own
identity provider under your agreement with it; have a lawyer confirm that it
isn't a sub-processor here.

*Deletion and return*, replace the first sentence as in the privacy policy.

## Open questions

- Which mail provider, and where it keeps logs.
- A company that starts without Slack accepts the terms by signing up: the page
  needs a line linking terms and privacy policy before `WEB_SIGN_UP` is turned on
  for the hosted service.
