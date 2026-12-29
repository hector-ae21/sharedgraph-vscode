# Security Policy

## Supported versions

The latest released version gets fixes. A security fix is always a new version.

## Reporting a vulnerability

**Do not open a public issue for a security vulnerability.**

Use GitHub's private vulnerability reporting: open the **Security** tab of this repository and
select **Report a vulnerability**. Only the maintainer can see it.

Give the version of the extension, of VS Code and of Sharedgraph, your operating system, the
steps to reproduce it and the impact you expect. This is a one-person project, so please allow
reasonable time for a fix before you publish it.

## What counts

These are the promises that matter most. A way to break one is a vulnerability:

- A workspace cannot choose the program the extension runs.
- The command is started without a shell, and text of a file is never read as part of a command.
- The extension does nothing in a workspace that is not trusted.
- A result only opens files inside the folders of the workspace.
- The extension sends nothing over the network by itself and has no telemetry.

Vulnerabilities in the `sharedgraph` command are reported in
[its repository](https://github.com/hector-ae21/ai_sharedgraph/security).
