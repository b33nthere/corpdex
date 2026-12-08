#!/usr/bin/env node
import { serve } from "./mcp.js";

// stdout is the protocol channel: log only to stderr.
serve(process.stdin, (line) => process.stdout.write(line), {
  apiKeys: { GB: process.env.COMPANIES_HOUSE_API_KEY },
});
