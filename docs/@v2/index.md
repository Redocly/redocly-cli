---
tocMaxDepth: 2
seo:
  title: Redocly CLI v2
  description: Use Redocly CLI v2 to lint, split, and bundle API descriptions, transform OpenAPI, build API docs, check Markdown with Recheck, and generate SDKs.
---

# Redocly CLI

Redocly CLI is an open source command-line tool for working with API descriptions, developer portals, and other API lifecycle operations including API linting, enhancement, and bundling.
It works with OpenAPI, AsyncAPI, and Arazzo descriptions, and format support varies by command.

`redocly` brings together the open source goodness with the rest of the Redocly offerings.
Authenticate, update APIs, publish documentation, and use the other tools to manage, polish and share the APIs throughout the API lifecycle.

{% cards columns=1 %}

{% card
    title="Great API docs"
    to="./api-docs"
  %}
Use open source Redoc CE or our hosted tools to create clear and useful documentation with local previews and static builds available.
{% /card %}

{% card
    title="Manage API description files"
    to="./file-management"
  %}
Split an OpenAPI or AsyncAPI description into logical chunks, bundle the chunks to create a single file, or join OpenAPI descriptions into one.
{% /card %}

{% card
    title="Transform OpenAPI"
    to="./decorators"
  %}
Publish a subset of endpoints, or use decorators to enhance your existing OpenAPI by adding, changing, or removing content.
{% /card %}

{% card title="API governance"
    to="./api-standards"
  %}
Check that your API is up to standard on every revision. Our ready-made rulesets, built-in and configurable rules let you compose the API standards that fit each of your APIs.
{% /card %}

{% card title="Markdown and prose linting"
    to="./recheck"
  %}
Lint the Markdown of your docs for structure, prose style, and Markdoc tags with one command, with presets from the Google and Microsoft style guides.
{% /card %}

{% card
    title="Generate SDKs"
    to="./commands/generate-client"
  %}
Generate typed SDKs for TypeScript, Python, Go, PHP, and Java from an OpenAPI description, or a ready-to-use CLI for your API.
The TypeScript client has zero runtime dependencies and comes with companions like Zod schemas, TanStack Query hooks, and mocks.
{% /card %}

{% /cards %}

{% admonition type="warning" %}
Starting with v2, Redocly CLI becomes a ESM-only package.
To install it with npm or run it with npx, you need a [supported Node.js version](./installation.md#requirements).

{% /admonition %}

## About Redocly and Redoc CE

Redoc CE is our open source API documentation tool.
Use `redocly` (this project) to work with your Redoc CE documentation projects.

Redocly CLI also supports many of the other operations you need to be successful working with API descriptions.
API linting, enhancement, bundling, and other tools are also available as part of this open source CLI tool.

Redocly offers a full suite of API lifecycle tools as commercial offerings; you can manage those from this tool too.

## Want to contribute?

Then join our active and supportive community! The source code is available [on GitHub](https://github.com/Redocly/redocly-cli).
