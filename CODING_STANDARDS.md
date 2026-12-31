# Coding standards

What a review checks, because no tool can. The build already checks formatting, lint, translation keys, module boundaries, layers, `@Service` names, schema changes for Aurora DSQL, and links between the docs.

## Comments

- **As few as possible**, in all code, tests, SQL, configuration and scripts.
- A comment earns its place only when the reason behind the code matters and cannot be seen from it: a hidden constraint, a workaround or a surprising choice.
- It says why, in one or two lines. What the code does belongs in clear names, so Javadoc or JSDoc that repeats a name goes away.
- Longer explanations go in the docs, an ADR or the pull request.

## Language

- Names in code, the API and the docs are the terms in the [glossary](GLOSSARY.md), and none of the words it lists under "Avoid".

## Database

- Writes go through `RetryingTransactions` and are safe to run twice. Large ones work in batches. See [AWS constraints](docs/aws-constraints.md).
- Every query on a table with a `space_id` is limited to the user's spaces ([backend README](backend/README.md#space-isolation)). The only exception is a user's own shares, limited to their user ID (ADR-0018).

## Frontend

- Amounts and calendar dates stay text ([frontend README](frontend/README.md#finance)).
- Every control has a name for screen readers and works with the keyboard.
- Some household data would be saved wrongly without an error if it is old: the members in a split, the usual split a form starts from, or a suggested transfer. A form loads such data again when it first needs it, and cannot save until the answer arrives. The old value stays available meanwhile, so having a value is not enough. For the record being edited, the last change wins.

## Tests

- Tests use the HTTP API with real PostgreSQL, or the rendered app with a fake API, and check what a client or user sees.
- When an API answer changes, the fake answers in the frontend tests change with it.
