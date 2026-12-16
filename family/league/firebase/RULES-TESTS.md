# Rules tests for the Rules Playground

Run these in the Firebase console before you publish `firestore.rules`: **Firestore Database > Rules >
Rules Playground**. Paste the rules into the editor first (the Playground tests the editor's text, not
what's live).

## Test data to create first (in the Data tab)

Create these docs by hand, so the `get()` and `exists()` calls in the rules have something to find.
`DAD` and `SK` are made-up uids for the Playground, not real accounts.

| Path | Fields |
|---|---|
| `leagues/main` | `adminUids` (array): `["DAD"]`; `scorekeeperUids` (array): `["SK"]`; `settings` (map): empty |
| `leagues/main/members/MEM` | `code` (string): `TEST-CODE-1`; `joinedAt` (timestamp): any |
| `leagues/main/events/e1` | `date` (string): `2027-01-08`; `status` (string): `scheduled` |
| `leagues/main/events/e2` | `date` (string): `2027-02-12`; `status` (string): `scheduled` |
| `leagues/main/nights/e1` | `eventId`: `e1`; `date`: `2027-01-08`; `postedBy`: `SK`; `posted`: true; `finish` (array, 2 maps); `knockouts` (map) |
| `leagues/other` | `adminUids` (array): `["OTHER"]` |
| `joinCodes/TEST-CODE-1` | `leagueId` (string): `main`; `active` (boolean): true |
| `joinCodes/OTHER-CODE-1` | `leagueId` (string): `other`; `active` (boolean): true |

In the Playground, choose **Authenticated** and type the uid (`DAD`, `SK`, `MEM`, `NEW`) as the
Firebase UID. "Unauthenticated" means signed out. For `serverTimestamp()` fields, the Playground's
"request.time" placeholder is what makes `== request.time` pass; tick the box for it if it shows one,
or leave those fields out and expect a deny (that's the rule working).

## Reads

| # | Who | Operation | Path | Expect |
|---|---|---|---|---|
| R1 | signed out | get | `leagues/main` | Deny |
| R2 | NEW (signed in, not joined) | get | `leagues/main` | Deny |
| R3 | MEM | get | `leagues/main` | Allow |
| R4 | MEM | get | `leagues/main/events/e1` | Allow |
| R5 | MEM | get | `leagues/main/nights/e1` | Allow |
| R6 | MEM | get | `leagues/other` | Deny |
| R7 | DAD (no member doc) | get | `leagues/main` | Allow |
| R8 | SK (no member doc) | get | `leagues/main/ledger/x` | Allow |
| R9 | NEW | get | `joinCodes/TEST-CODE-1` | Allow |
| R10 | NEW | list | `joinCodes` | Deny |
| R11 | signed out | get | `joinCodes/TEST-CODE-1` | Deny |
| R12 | MEM | get | `leagues/main/members/MEM` | Allow |
| R13 | MEM | get | `leagues/main/members/DAD` | Deny |
| R14 | DAD | list | `leagues/main/members` | Allow |
| R15 | MEM | list | `leagues` | Deny |

## Joining

| # | Who | Operation | Path | Data | Expect |
|---|---|---|---|---|---|
| J1 | NEW | create | `leagues/main/members/NEW` | `code: "TEST-CODE-1"`, `joinedAt: request.time` | Allow |
| J2 | NEW | create | `leagues/main/members/NEW` | `code: "OTHER-CODE-1"`, `joinedAt: request.time` | Deny (code is for another league) |
| J3 | NEW | create | `leagues/main/members/NEW` | `code: "WRONG-CODE-9"`, `joinedAt: request.time` | Deny (no such code) |
| J4 | NEW | create | `leagues/main/members/MEM` | `code: "TEST-CODE-1"`, `joinedAt: request.time` | Deny (someone else's uid) |
| J5 | NEW | create | `leagues/main/members/NEW` | `code: "TEST-CODE-1"`, `joinedAt: request.time`, `role: "admin"` | Deny (extra field) |
| J6 | MEM | update | `leagues/main/members/MEM` | `code: "TEST-CODE-1"` | Deny (write-once) |

## Members write nothing

| # | Who | Operation | Path | Expect |
|---|---|---|---|---|
| M1 | MEM | update | `leagues/main` (`settings: {}`) | Deny |
| M2 | MEM | create | `leagues/main/players/p1` | Deny |
| M3 | MEM | create | `leagues/main/nights/e2` | Deny |
| M4 | MEM | create | `leagues/main/ledger/x` | Deny |
| M5 | MEM | update | `leagues/main/rules/main` | Deny |
| M6 | MEM | create | `joinCodes/MY-OWN-CODE` (`leagueId: "main"`, `active: true`) | Deny |

## Scorekeeper

| # | Who | Operation | Path | Data | Expect |
|---|---|---|---|---|---|
| S1 | SK | create | `leagues/main/nights/e2` | `eventId: "e2"`, `date: "2027-02-12"`, `finish: [{pid:"a",place:1},{pid:"b",place:2}]`, `knockouts: {}`, `posted: true`, `postedBy: "SK"`, `postedAt: request.time` | Allow |
| S2 | SK | create | `leagues/main/nights/e2` | same, but `postedBy: "DAD"` | Deny (must post as yourself) |
| S3 | SK | create | `leagues/main/nights/e9` | same with `eventId: "e9"` | Deny (no such event) |
| S4 | SK | create | `leagues/main/nights/e2` | same, but `eventId: "e1"` | Deny (id must match the event) |
| S5 | SK | update | `leagues/main/nights/e1` (posted by SK) | valid night for e1 | Allow |
| S6 | SK | delete | `leagues/main/nights/e1` | | Deny |
| S7 | SK | update | `leagues/main` | `settings: {}` | Deny |
| S8 | SK | create | `leagues/main/ledger/x` | any valid entry | Deny |

## Commissioner

| # | Who | Operation | Path | Data | Expect |
|---|---|---|---|---|---|
| A1 | DAD | update | `leagues/main` | `settings: {name: "x"}`, `updatedBy: "DAD"`, `updatedAt: request.time` | Allow |
| A2 | DAD | update | `leagues/main` | `adminUids: ["SOMEONE"]`, stamped | Deny (can't remove yourself) |
| A3 | DAD | update | `leagues/main` | `secret: true`, stamped | Deny (unknown field) |
| A4 | DAD | create | `leagues/new` | anything | Deny (leagues are made in the console) |
| A5 | DAD | delete | `leagues/main` | | Deny |
| A6 | DAD | create | `leagues/main/players/p1` | `name: "Test"`, `active: true`, stamped | Allow |
| A7 | DAD | delete | `leagues/main/players/p1` | | Deny (deactivate instead) |
| A8 | DAD | create | `leagues/main/ledger/x` | `type: "dues"`, `amountCents: 2000`, `date: "2027-01-08"`, `note: ""`, `pid: "p1"`, `createdBy: "DAD"`, `createdAt: request.time` | Allow |
| A9 | DAD | create | `leagues/main/ledger/x` | same with `amountCents: 20.5` | Deny (whole cents only) |
| A10 | DAD | create | `leagues/main/ledger/x` | same with `amountCents: -500` | Deny (only adjustments can be negative) |
| A11 | DAD | create | `leagues/main/ledger/x` | `type: "adjustment"`, `applies: "vegas"`, `amountCents: -500`, rest as A8 | Allow |
| A12 | DAD | update | `leagues/main/ledger/x` | anything | Deny (delete and re-add instead) |
| A13 | DAD | delete | `leagues/main/events/e1` | | Deny (it has a posted night) |
| A14 | DAD | delete | `leagues/main/events/e2` | | Allow |
| A15 | DAD | create | `joinCodes/LEAGUE-2027` | `leagueId: "main"`, `active: true` | Allow |
| A16 | DAD | create | `joinCodes/LEAGUE-2027` | `leagueId: "other"`, `active: true` | Deny (not admin there) |
| A17 | DAD | create | `joinCodes/short` | `leagueId: "main"`, `active: true` | Deny (8+ capitals, digits or dashes) |
| A18 | DAD | update | `leagues/main/rules/main` | `sections: []`, stamped | Allow |
| A19 | DAD | delete | `leagues/main/nights/e1` | | Allow (un-post a night) |
| A20 | OTHER | update | `leagues/main` | `settings: {}`, stamped | Deny |

Delete the test docs (and `leagues/other`) when you're done, or do all this before creating the real
league.
