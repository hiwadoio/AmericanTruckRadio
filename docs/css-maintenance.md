# CSS maintenance

## Stylesheet ownership and load order

The Go site generator publishes the shared public stylesheets in this order:

1. `styles.css` — foundational tokens, layout, and component defaults.
2. `styles-refinements.css` — accumulated visual refinements for the public site. Its source order is currently part of the design and must be preserved.
3. `styles-pages.css` — Help/Contacts page styles and the shared accessible header navigation.

The admin panel loads `web/admin/admin.css` independently. It is not part of the public stylesheet cascade.

## Safe editing rules

- Add new foundational rules to `styles.css`, not to the end of the refinement file.
- Put Help/Contacts-only rules in `styles-pages.css`.
- Keep admin-only rules in `web/admin/admin.css`.
- Do not reorder existing refinement blocks or move declarations across media queries without checking the rendered result at desktop, tablet, and mobile widths.
- Avoid adding `!important`. Prefer fixing the selector or source order. Existing declarations are retained until their cascade effects can be verified.
- When removing an override, check all matching states (default, hover, focus-visible, active, disabled) and responsive breakpoints.
- Keep the shared public stylesheet order and cache-busting versions aligned in the Go templates.

## Automated safeguards

`scripts/check-css.mjs` checks balanced CSS syntax, required generated assets, public stylesheet order, shared cache versions, and the admin stylesheet link.

It also enforces a non-increasing `!important` budget based on the current baseline:

| Stylesheet | Current ceiling |
| --- | ---: |
| `styles.css` | 4 |
| `styles-refinements.css` | 1,406 |
| `styles-pages.css` | 69 |
| `web/admin/admin.css` | 33 |

The ceilings should only be lowered after deliberate cleanup. Do not raise them to silence a failed check.

## Refactoring approach

The refinement stylesheet contains historical design iterations that still participate in the cascade. A repeated selector is not automatically dead code: an earlier rule can still provide properties that later rules do not override, or affect a different media query/state. Remove or consolidate rules only after comparing the full selector, media context, specificity, and intervening cascade.
