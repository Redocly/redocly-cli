---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect ignored the `successActions` and `failureActions` of a workflow in the steps that define their own `onSuccess` or `onFailure`.
An action of the step overrides the workflow action with the same name, and the other workflow actions apply after the actions of the step.

**Warning:** A workflow action can run for a step where it was ignored before, and change which steps run next.
To keep the previous flow, add an action with the same name to the step.
