Put real letter photos here for the eval (they are git-ignored, so they never leave your machine).

For each photo `name.jpg` add `name.json`:

```json
{ "set": "letter", "today": "2027-01-04", "expect": { "kind": "letter", "deadlineOneOf": ["2027-02-01"], "mentions": ["bezwaar"] } }
```

Black out names, addresses, BSNs and account numbers before taking the photo.
