# 0011: Expired browser data is deleted on the next visit

Status: accepted, 2026-12-19. Departs from the proposal.

## Context

The proposal says saved data is wiped when its timer runs out, whether or not the user returns. A web page can't run code while it's closed, and IndexedDB has no built-in expiry.

## Decision

Delete expired data on page load before anything is shown, on focus, and every minute while the page is open. Tell users plainly that closed pages can't clean up.

## Alternatives

- **Memory only:** fully meets the promise and is already the default. Removing opt-in saving altogether is the safest choice if the owner prefers it.
- **Encrypt the saved data with a key kept in a session cookie or sessionStorage:** data would become unreadable when the browser closes, but saving would then barely outlast the tab, which defeats its purpose.
- **Service worker timers:** browsers don't guarantee that they run.

## Consequences

Expired data can remain on a shared computer if the user doesn't return. The notice warns against saving there.
