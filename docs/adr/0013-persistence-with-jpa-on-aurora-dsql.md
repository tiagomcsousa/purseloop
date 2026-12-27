---
status: Accepted
date: 2026-12-19
---

# 0013. Persistence with JPA on Aurora DSQL

## Context and problem statement

Code runs on local PostgreSQL now and on Aurora DSQL later (ADR-0007). DSQL creates indexes differently and does not make conflicting writers wait: both run, the first to commit wins, and the other fails. The first migrations and writes set the pattern for every module.

## Decision drivers

- The same code and migrations run on both databases
- Access to spaces can be enforced centrally (ADR-0003)
- Problems appear locally, not first on AWS

## Considered options

1. **Spring Data JPA** (Hibernate)
2. `JdbcClient` with handwritten SQL
3. Spring Data JDBC

## Decision outcome

Chosen option: **Option 1**, because Hibernate can apply a space filter centrally, and the team knows it well.

- **Flyway owns the schema.** Hibernate only validates it. IDs are UUIDv7, generated in the application (ADR-0005).
- **Indexes** are written as `CREATE INDEX ${indexAsync} ...`. The Flyway placeholder is empty on PostgreSQL and `ASYNC` on DSQL.
- **Every write goes through `RetryingTransactions`**, which runs the whole transaction again on SQLSTATE `40001`, and on `40P01`, a deadlock, which only PostgreSQL reports. "Find or create" work can also retry a unique violation (`23505`). It is a component, not annotations, because the conflict appears at commit: the retry must wrap the transaction, and here that order is visible.
- **Work inside a transaction may run several times**, so it has no effects outside the database.
- **Local isolation is `REPEATABLE READ`**, so conflicting updates also fail on PostgreSQL. We do not rely on pessimistic locks.
- **The driver leaves row values out of error messages** (`logServerErrorDetail=false`), because they would end up in the logs (ADR-0011).

### Consequences

- Good, because conflicts and retries are tested against a real database.
- Bad, because Hibernate makes startup on Lambda slower. SnapStart should hide most of it.
- Bad, because PostgreSQL still differs from DSQL: a conflicting update waits and then fails at the statement, not at commit. Go-live step G2 checks the real behaviour.

## Pros and cons of the options

### `JdbcClient`

- Good, because all SQL is visible in reviews and startup is fast.
- Bad, because each query must remember the space filter.

### Spring Data JDBC

- Good, because it is simpler than JPA and is designed around aggregates.
- Bad, because it has no central query filter.

## More information

- [Aurora DSQL concurrency control](https://docs.aws.amazon.com/aurora-dsql/latest/userguide/working-with-concurrency-control.html)
- [Aurora DSQL asynchronous indexes](https://docs.aws.amazon.com/aurora-dsql/latest/userguide/working-with-create-index-async.html)
