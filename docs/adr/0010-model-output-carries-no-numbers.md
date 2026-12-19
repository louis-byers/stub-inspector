# 0010: Model output carries no numbers

Status: accepted, 2026-12-19. Stricter than the proposal.

## Context

The proposal checks that every number in a model draft matches a finding. A number can match and still be wrong, for example when two findings' amounts are swapped.

## Decision

- **Letter:** the model writes placeholders, and our code fills in the figures. Any digit or number word rejects the draft.
- **Assistant:** the model copies the user's own words into quote fields, and our code parses them. Its one free-text field can't contain figures.

## Why

- It directly satisfies the rule that the model never produces a number.
- A figure is always attached to the right finding.
- "Contains no digits" is easier to test than "every number is correct".

## Consequences

- Some good drafts will be rejected for harmless phrases such as "two periods". The user gets the template instead.
- The assistant refers to a finding by ID, and the browser shows its figures.
