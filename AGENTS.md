# Multilingual production requirement

Every new or changed user-facing page and flow must support English, Spanish,
and Portuguese (en/es/pt). This includes headings, labels, help text, validation,
statuses, accessibility labels, empty/success/error states and notifications.
Use the shared locale and translation infrastructure; do not hard-code visible
copy in components or display raw API English/status enums to customers.

Add equivalent keys in all three locale namespaces before shipping. Keep the
language switcher on the current route and preserve in-progress form data.
Operator-entered names, bank identifiers and free-text notes remain unchanged.

Run the repository's i18n parity check and relevant render tests. Verify all
three languages on the live affected page, including mobile layout and language
switching. Code completion alone is not release completion.

Publish through GitHub merge → Replit Shell pull of the exact merged commit →
Replit publication → live verification. Preserve unrelated work and generated
checkpoints; do not force-pull or overwrite divergent source histories.
