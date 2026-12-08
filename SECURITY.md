# Security policy

## Reporting a vulnerability

Please report security problems privately through [GitHub's private vulnerability reporting](https://github.com/b33nthere/company-registry/security/advisories/new), not in a public issue.

You can expect a first answer within 7 days. Once a fix is released, you will be credited in the changelog unless you prefer otherwise.

## Supported versions

Only the latest released version gets security fixes.

## Scope

Things we care about include:

- data from a register that could inject terminal escape codes or break the JSON-RPC stream of the MCP server,
- API keys being sent anywhere other than the register they belong to,
- requests to hosts other than the documented register endpoints.
