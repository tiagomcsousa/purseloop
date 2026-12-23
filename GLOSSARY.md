# Glossary

The language of Purseloop. Code, docs and the API use these terms.

**User**:
A person who uses Purseloop.
_Avoid_: account, profile, customer

**Sign-in identity**:
How an identity provider knows a user. A user can have several, for example one with a password and one with Google.
_Avoid_: login, credentials

**Space**:
The owner of data, and the boundary of who can see it. Every record belongs to exactly one space.
_Avoid_: tenant, workspace, household

**Personal space**:
The private space each user gets automatically. Its only member is its owner.
_Avoid_: private space, default space

**Group**:
A space that a user creates to share with other people, such as a household, a trip or friends.
_Avoid_: team, shared space

**Membership**:
A user's place in a space, with a role: owner or member.
_Avoid_: participation, access

**Entry**:
An expense or an income recorded in a space, with an amount, a currency, a date and a category.
_Avoid_: transaction, movement, record

**Expense**:
An entry for money spent. Its amount is positive.
_Avoid_: cost, debit, payment

**Income**:
An entry for money received. Its amount is positive.
_Avoid_: revenue, credit, earning

**Balance**:
What was earned minus what was spent in a month or a year, for each currency. It says nothing about the money in a bank account, or about what people in a group owe each other.
_Avoid_: difference, left, savings

**Category**:
What an entry was for, such as groceries or salary. It belongs to one space and is for expenses or for incomes, never both.
_Avoid_: tag, label, type

**Counterparty**:
The shop, company or person on the other side of an entry. Optional. The UI says "Where" for an expense and "From" for an income.
_Avoid_: merchant, vendor, payee
