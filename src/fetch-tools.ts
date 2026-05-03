import { Composio } from "@composio/core";
import { writeFile } from "fs/promises";

async function main() {
  const composio = new Composio({ apiKey: process.env.COMPOSIO_API_KEY });
  for (const toolkit of ["googlesuper", "github"]) {
    const tools = await composio.tools.getRawComposioTools({
      toolkits: [toolkit],
      limit: 1000,
    });
    await writeFile(`${toolkit}_tools.json`, JSON.stringify(tools, null, 2));
    console.log(`${toolkit}: ${tools.length} tools`);
  }
}
main();
