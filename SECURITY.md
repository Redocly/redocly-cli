# Security policy

## Report a vulnerability

Email the report to [security@redocly.com](mailto:security@redocly.com).
Don't open a public issue or a pull request for a vulnerability.

The [Redocly vulnerability disclosure policy](https://redocly.com/vulnerability-disclosure-policy) applies to this repository.
The policy describes the authorization for security research, the response times, and the disclosure rules.
The policy also covers the hosted Redocly services, which this file doesn't describe.

For a report about Redocly CLI, add to what the policy asks for:

- The version of Redocly CLI or of the `@redocly/*` package, and the version of Node.js.
- The command that you ran, and the `redocly.yaml` file.
- A minimal API description that reproduces the problem, with every file that it references.
- The inputs that the attacker controls, and how the attacker receives the result.

Replace credentials and private URLs with examples before you send the report.

## Supported versions

Security fixes go into the latest release of Redocly CLI and of the `@redocly/*` packages in this repository.
Check that the latest release has the problem before you report it.

## Security model

Redocly CLI is a development tool.
It runs with the permissions of the user or of the CI job that starts it, and it has no sandbox.
The security model says what Redocly CLI protects when it reads an API description, and what it leaves to the person who runs it.
A report is a vulnerability in Redocly CLI when it breaks a protection from the first list below.

### What Redocly CLI protects

- Redocly CLI doesn't run code from an API description, an Arazzo description, or an overlay.
- Redocly CLI writes files only to the output location that the user gave.
- A document that Redocly CLI loads from a URL can't read local files, with a `$ref` or with `$file()` in Arazzo.

### What Redocly CLI leaves to you

- Redocly CLI follows every `$ref` of a local API description.
  It reads any local file that the user can read, and it requests any URL.
- A document from a URL can reference other URLs.
- The `respect` command sends the requests that the Arazzo description defines to the servers that the description names.
- Redocly CLI trusts the `redocly.yaml` file, the plugins that the file loads, the command-line arguments, and the environment variables.

## Untrusted API descriptions

Don't run Redocly CLI on an API description that you don't trust.
If you have to, run Redocly CLI in an isolated environment that has no credentials and no access to your network or your files.
