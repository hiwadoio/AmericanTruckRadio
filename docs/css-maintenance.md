# CSS maintenance

## Stylesheet ownership and load order

The Go site generator publishes the shared public stylesheets in this order:

1. `styles.css` — foundational tokens, layout, and component defaults.
2. `styles-refinements.css` — public-site refinement layer. It now has a numbered component/intent index, but its sections deliberately remain in historical cascade order; later sections override earlier ones. The section headings are organizational only and do not change CSS behavior.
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

`scripts/check-css.mjs` checks balanced CSS syntax, repeated identical declarations inside a single rule (including rules nested under media queries), required generated assets, public stylesheet order, shared cache versions, and the admin stylesheet link.

It also enforces a non-increasing `!important` budget based on the current baseline:

| Stylesheet | Current ceiling |
| --- | ---: |
| `styles.css` | 4 |
| `styles-refinements.css` | 1,273 |
| `styles-pages.css` | 69 |
| `web/admin/admin.css` | 32 |

The ceilings should only be lowered after deliberate cleanup. Do not raise them to silence a failed check. The checker also rejects repeated identical declarations inside one rule; repeated selectors across separate rules remain allowed because their cascade positions and media contexts may be intentional.

## Refactoring approach

The refinement stylesheet contains 31 numbered historical design sections that still participate in the cascade. Its headings make the major areas discoverable without changing their source order. A repeated selector is not automatically dead code: an earlier rule can still provide properties that later rules do not override, or affect a different media query/state. Remove or consolidate rules only after comparing the full selector, media context, specificity, and intervening cascade.

## Header wordmark cleanup

The shared header is intentionally wordmark-only: the decorative `.brand-icon` and `.brand-sub` elements are hidden by the final public refinement rules. Their historical sizing, color, pseudo-element, and breakpoint declarations were removed from the public stylesheets because they cannot affect the rendered layout while those elements remain hidden. This cleanup removed 55 obsolete brand-icon/subtitle rules (including their breakpoint variants) and 5.6 KB of inactive CSS. The markup is retained for compatibility; active `.brand` and `.brand-title` rules, navigation, locale controls, and the Workshop link are unchanged.

## Current refactoring boundary

The latest organization pass changed comments only; the CSS declarations and their order are byte-for-byte equivalent after comments are stripped. This is intentional: the stylesheet has accumulated multiple competing header, brand, station-row, and player treatments, and collapsing them without browser-level computed-style checks would risk regressions. The next semantic pass should consolidate one component at a time with visual checks at desktop, tablet, and mobile breakpoints. CI validation is a static structural guard, not a substitute for computed-style or browser-based visual regression testing.


## Whole-stylesheet cleanup

The four stylesheets are audited together: the shared public layers and the separate admin layer. CI preserves nested at-rule context and rejects repeated identical declaration blocks when both selector and at-rule context match. Obsolete selectors may be removed only after checking current templates, browser scripts, generated content inputs, and admin markup. Repeated selectors with different declarations are retained because they may intentionally represent cascade stages or responsive states. Do not reduce `!important` mechanically; change precedence only with computed-style and visual-regression evidence.


## Design-token architecture

The public palette is defined once in `:root` in `styles.css`. Public-page rules should consume these semantic tokens (`--ink`, `--pine`, `--cream`, `--paper`, `--orange`, and the supporting palette) instead of repeating their literal hex values. The admin workspace has its own independent `--atr-*` palette in the final admin refinement layer; rules in that layer should use those tokens. Do not share admin and public tokens by aliasing one page's theme to the other: the two surfaces intentionally have distinct palettes and independent stylesheets.

This pass replaces exact palette literals in declaration values only; it does not rewrite selectors, media queries, state rules, shadows with alpha colors, or the historical cascade order. The duplicate initial admin `:root` block was removed because the next root block repeats every one of its variables with the same values and adds `--shadow`; the computed global token values are unchanged. CI budgets now match the reduced `!important` counts and will prevent regressions.



## Admin component and state tokens

The final admin refinement layer owns the `--atr-*` theme and its component tokens. Shared semantic values such as raised/soft surfaces, line strengths, muted text, danger states, focus ring, and control/card radii are declared in its `:root` block. Admin controls, cards, navigation, and status elements should reference these tokens rather than repeat the same palette literals. Keep public-site tokens and admin tokens separate: they represent intentionally different themes.

Token substitutions in this pass preserve the exact original color values and do not change selector specificity, declaration order, breakpoints, dimensions, or interaction states. New semantic tokens are aliases for existing colors, not a visual redesign.



## Keyboard focus visibility

The admin workspace provides a dedicated `:focus-visible` outline for buttons and links. It appears for keyboard navigation without changing the default, hover, or pointer interaction appearance. The CSS integration check asserts that both interactive element types retain this rule and that it declares an outline; this prevents later component cleanup from silently removing the keyboard focus indicator.



## Accessibility and interaction-state baseline

The public bundle provides a shared `:focus-visible` outline for links, buttons, and form controls. The admin bundle provides matching keyboard focus for links, buttons, and its form controls using the admin semantic color token. Pointer-driven styling is unchanged. Both primary bundles must honor `prefers-reduced-motion` by disabling animations and transitions and turning off smooth scrolling. The CSS CI check validates these rules in addition to syntax, duplicate declarations, duplicate rules, generated assets, and cache versions. Help and Contacts inherit the public baseline through the shared stylesheet loaded first.





## Source modules and generated CSS bundles

The large refinement, information-page, and admin stylesheets are maintained as ordered source modules:

- `web/styles/refinements/` — five chronological cascade modules for the public site's refinement layer.
- `web/styles/pages/` — Help/Contacts styles and shared header navigation.
- `web/admin/styles/` — admin foundation, content studio, CMS workspace, layout refinements, and interaction/accessibility rules.

The first extraction is byte-preserving: concatenating each module group reproduces its existing CSS bundle exactly. Selector specificity, declaration order, media-query order, and the resulting cascade are therefore unchanged. The generated bundles remain the assets linked by the pages and copied by the Go site generator.

After editing a module, run `node scripts/build-css.mjs` to regenerate the bundles. CI runs `node scripts/build-css.mjs --check` and fails if any generated bundle is stale, then runs the CSS syntax, duplicate-rule, accessibility, and cache-version checks. Module order is intentional: later modules contain historical overrides of earlier declarations. Do not reorder modules simply to group similarly named selectors; that can change the interface.



## Core stylesheet modules

The base public stylesheet is now maintained in `web/styles/core/`:

- `01-foundation.css` — design tokens, reset, document defaults.
- `02-header-and-hero.css` — site masthead, navigation, locale controls, hero and primary actions.
- `03-directory-and-stations.css` — intro, statistics, filters, tabs, station grid and station actions.
- `04-radio-player-and-sidebar.css` — radio deck, transport controls, player state, sidebar and timer.
- `05-workshop-and-footer.css` — Workshop promotion and footer.
- `06-responsive-and-accessibility.css` — responsive breakpoints, reduced motion and keyboard focus.

As with the other CSS groups, module concatenation reproduces `styles.css` byte-for-byte. Edit source modules and run `node scripts/build-css.mjs`; CI checks that the checked-in bundle is synchronized.

