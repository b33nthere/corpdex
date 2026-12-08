#!/usr/bin/env node
import { main } from "./cli.js";

const argv = process.argv.slice(2);

if (argv[0] === "mcp") {
  // `company-registry mcp` starts the MCP server (this is what MCP clients run).
  const { runMcp } = await import("./mcp-main.js");
  await runMcp(argv.slice(1));
} else {
  main(argv, {
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
    env: process.env,
  }).then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      process.stderr.write(`${e instanceof Error ? e.stack : e}\n`);
      process.exitCode = 2;
    },
  );
}
