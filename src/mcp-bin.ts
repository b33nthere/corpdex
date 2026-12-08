#!/usr/bin/env node
import { runMcp } from "./mcp-main.js";

// Same as `company-registry mcp`.
await runMcp(process.argv.slice(2));
