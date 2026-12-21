// One MCP session to a server, for code that calls several of its tools in a row.
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import type { QueryContext } from "apps"

export type Json = Record<string, unknown>
export type CallTool = (name: string, args: Json) => Promise<unknown>

export const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null

/** The JSON a tool returned: its structured content, unwrapped from `{ result }`. */
const payloadOf = (result: Json): unknown => {
  let value: unknown = result.structuredContent
  if (value === undefined && Array.isArray(result.content)) {
    const block = result.content.find((item): item is { type: "text"; text: string } => item?.type === "text")
    value = block ? JSON.parse(block.text) : undefined
  }
  const wrapped = isObject(value) && Object.keys(value).length === 1 && "result" in value
  return wrapped ? (value as { result: unknown }).result : value
}

/** Open one session for the caller's account, use it, and close it. */
export const withMcp = async <T>(
  options: { url: string; headers: Record<string, string>; fetch: QueryContext["fetch"]; signal: AbortSignal; label: string },
  use: (call: CallTool) => Promise<T>,
): Promise<T> => {
  const client = new Client({ name: "personal-os", version: "1.0.0" })
  const transport = new StreamableHTTPClientTransport(new URL(options.url), {
    fetch: options.fetch,
    requestInit: { headers: options.headers },
  })
  await client.connect(transport, { signal: options.signal })
  try {
    return await use(async (name, args) => {
      const result = await client.callTool({ name, arguments: args }, undefined, { signal: options.signal })
      if (result.isError) throw new Error(`${options.label} ${name} failed: ${JSON.stringify(result.content).slice(0, 300)}`)
      return payloadOf(result)
    })
  } finally {
    await client.close()
  }
}
