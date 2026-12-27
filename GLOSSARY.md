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
A space that a user creates to share with other people. The household is the only kind for now.
_Avoid_: team, shared space

**Household**:
A group for people who live together and share expenses. A user is in at most one.
_Avoid_: home, family

**Invitation**:
A link that lets one person join a household. It works once and expires.
_Avoid_: invite code, request

**Display name**:
The name other members of a household see for a user.
_Avoid_: username, nickname

**Membership**:
A user's place in a space, with a role: owner or member.
_Avoid_: participation, access

**Former member**:
Someone who left a household or was removed from it. The expenses and transfers that involve them are locked.
_Avoid_: ex-member, deleted user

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

**Payer**:
Who paid a household expense: one member, or the shared account.
_Avoid_: buyer, spender

**Split**:
How a household expense is divided between members: equally, by exact amounts or by percentages.
_Avoid_: division, allocation

**Usual split**:
The split that a household's new expenses start with: equally or by percentages. It never changes an expense that already exists.
_Avoid_: default split

**Share**:
The part of a household expense that one member bears, whoever paid it. The shares of an expense add up to its amount.
_Avoid_: part, quota, portion

**Shared account**:
A bank account that members of a household fill together to pay its expenses. Purseloop knows what was paid from it, added and taken out, not its bank balance.
_Avoid_: joint account, pot, wallet

**Transfer**:
Money moved between two members of a household, or between a member and the shared account. It is neither an expense nor an income.
_Avoid_: settlement, contribution, payment

**Position**:
What a member put into the household minus their shares, for each currency. Below zero they still have to pay, above zero they are ahead. The UI shows it under "To settle".
_Avoid_: balance, debt
