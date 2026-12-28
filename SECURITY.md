# Security policy

## Supported versions

Only the latest release of each package and the `main` branch receive security fixes:
`@merfolk-js/mermaid-kit`, `@merfolk-js/astro-mermaid-kit` and `@merfolk-js/starlight-mermaid`.

## Reporting a vulnerability

Please do not open a public issue for a security problem. Report it privately through
[GitHub private vulnerability reporting](https://github.com/merfolk-js/mermaid-kit/security/advisories/new).

Include what you found, the steps to reproduce it and the version or commit you tested. You can
expect an acknowledgement within a few days. Fixes are published with a GitHub security advisory
and a changelog entry.

## Scope

The kit runs at build time: it renders Mermaid diagrams to static SVG and adds the lightbox script
to the built pages. Reports about the kit's code, its generated output, the docs site or its CI and
release workflows are in scope. Vulnerabilities in Astro, Mermaid or another
dependency belong in that project; report them there. If a vulnerable dependency version affects
the kit, Dependabot updates it.



*   badly   formatted
