# Ashkeeper UI rules

## Keep form controls consistent

Use the shared styles in [styles.ts](src/lib/constants/styles.ts) for every new or changed form. Set dimensions in [globals.css](src/globals.css). Never override field height, padding, corner radius or browser appearance in a feature component. Adjust the parent layout for width and spacing.

- Use `FIELD` for text inputs, selects and textareas. Use `LABELED_FIELD` below a visible label for a 6 px gap. Associate the label with its control.
- Single-line inputs and selects share a 2.5rem height (40 px by default). Align the edges of stacked fields. Textareas start at 6rem (96 px) and can grow.
- Keep the 8 px corner radius, 12 px left inset and shared focus styling. Reserve room for the dropdown arrow. Preserve native keyboard controls and visible focus in high contrast mode.
- Use `ACTION` for primary buttons and `ROW` for menu rows. Both have a 40 px minimum height. Use `CHECKBOX` and `ICON` for compact controls. The sidebar search wrapper owns the field height. The chat composer grows with its content.

When adding a form, extend the shared form checks in [chat.e2e.ts](tests/chat.e2e.ts). Verify default and focused controls at 580 × 520 and 1440 × 860 in Chromium and WebKit. See [Contributing](CONTRIBUTING.md#run-checks) for commands.
