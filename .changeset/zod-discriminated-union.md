---
'@redocly/client-generator': minor
'@redocly/cli': minor
---

Updated the `zod` client generator to emit `z.discriminatedUnion` for unions with a discriminator whose mapping covers every member, when each member declares the discriminator as a required literal or enum with exactly its mapped values. Validation errors now name the failing field of the selected branch.
