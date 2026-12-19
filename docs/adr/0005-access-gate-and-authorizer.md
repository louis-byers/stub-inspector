# 0005: Access gate, authorizer and origin check

Status: accepted, 2026-12-19

## Decision

- A CloudFront Function checks the key at the edge and sets an `HttpOnly` session cookie.
- A Lambda authorizer checks it again, reading headers that the edge sets, with a 300-second cache.
- Every handler also checks the origin secret, in both private and public modes.
- The site and API use a custom domain.

## Why

- **Cookie set at the edge:** the page can send the key in a header, and the function can reply with `Set-Cookie`. Page scripts never hold a readable cookie.
- **SHA-256 with salt:** CloudFront Functions supports it, and keys are random, so a slow password hash adds nothing.
- **Header identity sources:** requests without them are refused without running the Lambda, and the cache works per key.
- **Check in handlers:** public mode doesn't use the authorizer, so something else must verify the origin header.

## Departures from the proposal

- The origin secret is also stored in an SSM SecureString, because Lambdas must read it.
- The custom domain is required, because the default API endpoint is disabled.

## Alternatives

- **Mutual TLS from CloudFront:** stronger than a shared header, but not in the Free plan.
- **IAM authorization or Cognito:** IAM signing isn't offered for this type of origin, and Cognito would mean user accounts.

## Consequences

A revoked key can keep working at the API for up to five minutes, though the edge refuses it sooner.
