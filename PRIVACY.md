# Privacy

This covers the hosted MCP server at `https://corpdex.onrender.com/mcp`. The npm package and a server you run yourself send nothing anywhere except the public registries you query.

**What the server receives.** The arguments of each tool call: a country, a company number, a company name or a VAT number. Nothing else: there are no accounts, no sign-in and no cookies.

**What it does with them.** It sends them to the public registry or service that answers the question (for example ARES, the Brønnøysund register, VIES or GLEIF; the full list is in the [README](README.md#supported-registers)) and returns the answer. The EU, UN and OFAC sanctions lists are downloaded whole and checked on the server, so names are not sent to those sources.

**What it keeps.** Nothing. The server writes no logs of requests, keeps no database, and holds registry answers in memory for up to an hour (gone on restart) so repeated questions don't hit the registries again. For rate limiting (60 requests a minute) it counts requests per IP address in memory and forgets each address within two minutes.

**The host.** The server runs on [Render](https://render.com), which may keep its own standard access logs (IP address, time, path) under [its privacy policy](https://render.com/privacy). The registries you query see the request coming from Render, not from you.

**Questions.** Open an issue at https://github.com/b33nthere/corpdex/issues.
