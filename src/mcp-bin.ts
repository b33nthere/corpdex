#!/usr/bin/env node
import { runMcp } from "./mcp-main.js";

// Same as `corpdex mcp`.
await runMcp(process.argv.slice(2));
