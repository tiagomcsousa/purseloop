---
status: Accepted
date: 2026-12-15
---

# 0004. Authentication with OIDC

## Context and problem statement

Users must sign in securely from a PWA on iPhone, and later possibly from a Capacitor app. We do not want to build or operate password storage, email verification, password reset or social login ourselves.

## Decision drivers

- No custom credential handling
- Free or nearly free at small scale
- Works for a browser PWA now and a native wrapper later
- Avoid lock-in to one identity provider
- Local development without cloud dependencies

## Considered options

1. **Authorization Code + PKCE in the PWA**, Spring Boot as an OAuth2 Resource Server
2. **Backend-for-Frontend (BFF):** Spring performs the login, and the browser only holds a secure session cookie
3. Custom username/password authentication in Spring

## Decision outcome

Chosen option: **Option 1**.

- **Identity providers:** Amazon Cognito in production, using its hosted Managed Login. Keycloak runs locally in Docker for development and tests. The application only relies on standard OIDC, so either provider works.
- **Login methods:** email + password at first. Google comes later. Sign in with Apple is added once a paid Apple Developer account exists.
- **Frontend:** Angular uses Authorization Code with PKCE. Access tokens are short-lived, and refresh tokens rotate.
- **Backend:** Spring Security Resource Server validates JWTs against the provider's JWKS.
- **Authentication vs authorisation:** the token only proves identity (the `sub` claim). Spaces, memberships and roles live in our own database (ADR-0003). No group or role claims are configured in the identity provider.
- **Linking users to identities:** a user has our own ID and one or more sign-in identities, each an issuer and `sub`. Changing provider or adding Google adds an identity and keeps the user ID. Identities are never linked automatically by email, because that can allow an account takeover.
- **Token checks:** signature, issuer, expiry and client. The claim that names the client is configuration. It is `client_id`, as in Cognito, and the local Keycloak realm adds the same claim. ID tokens do not carry it, so they are rejected.
- **Token storage:** the PWA keeps tokens in `localStorage`, because iOS often closes PWAs and users would otherwise have to sign in again and again. Checked again on 2027-01-02 and kept, with the mitigations below. We look at it again before a public launch.
- **Closed sign-up:** until a public launch, only an administrator can create accounts (`AllowAdminCreateUserOnly` in Cognito). Opening sign-up later is configuration, but first needs the privacy policy, the terms and account deletion.
- **Session:** access tokens last 1 hour and refresh tokens 30 days. Cognito counts the 30 days from sign-in, and rotation does not extend them, so users sign in again every month.
- **MFA:** optional TOTP can be enabled in Cognito later. Nothing to design now.

### Consequences

- Good, because we store no passwords, and Cognito's free tier (10,000 monthly users for direct and social sign-in, with no expiry) covers us.
- Good, because changing provider means changing configuration, not code.
- Good, because the flow works the same for the PWA and for a future Capacitor app.
- Bad, because tokens are reachable by JavaScript in the browser. We mitigate this with short token lifetimes, refresh token rotation and a strict Content Security Policy.
- Bad, because Keycloak and Cognito differ in details (claims, logout). Integration tests run against Keycloak, and the app is verified against Cognito at [go-live](../go-live-plan.md). Until then, code follows the [AWS constraints](../aws-constraints.md).

## Pros and cons of the options

### BFF

- Good, because tokens never reach the browser, which is the most secure browser pattern.
- Bad, because it needs server-side sessions, more moving parts and extra care with cookies in a Capacitor app. We can revisit it if the risk profile changes.

### Custom authentication

- Bad, because it means owning password security, resets and verification, which is high risk with no benefit.

## More information

- Updated 2027-01-02: closed sign-up, session length, and Google moved to after go-live. Before adding Google, check whether the closed sign-up also stops a first sign-in through Google. If not, a [pre sign-up trigger](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-working-with-lambda-triggers.html) must refuse it.
- [Cognito refresh tokens and rotation](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-the-refresh-token.html)
- Updated 2026-12-19 (Phase 1, step 3): added identity linking, token checks and token storage.
- [Amazon Cognito pricing](https://aws.amazon.com/cognito/pricing)
