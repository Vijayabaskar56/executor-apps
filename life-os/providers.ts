import { decodeJson, defineProvider, object, oauth2, plain, secrets, string } from "apps"
import { mcpHealth } from "apps/mcp"

// TickTick and Todoist are copied verbatim from Executor's catalog apps. A provider's id
// comes from its whole definition except `hosts`, setup help and `health`, so keeping them
// identical lets an account already connected to those apps link here without a new sign-in,
// and lets Executor Cloud use its own sign-in client for them.

type OAuthAccount = { readonly fields: { readonly access_token: string } }

/** The headers that send an OAuth account's token to its server. */
export const oauthHeaders = (account: OAuthAccount) => ({ Authorization: "Bearer " + account.fields.access_token })

// From the catalog `ticktick` app (quick add of TickTick's MCP server).
export const ticktickUrl = "https://mcp.ticktick.com/"
export const ticktick = defineProvider({
  name: "TickTick",
  hosts: ["mcp.ticktick.com"],
  auth: { oauth: oauth2({ discover: ticktickUrl }) },
  health: (check) => mcpHealth(check, { url: ticktickUrl, headers: oauthHeaders(check.account) }),
})

const TodoistUser = object({ id: string(), full_name: string() })

// From the catalog `todoist` app (@executor.sh/todoist).
export const todoist = defineProvider({
  name: "Todoist",
  hosts: ["api.todoist.com"],
  auth: {
    token: secrets({
      label: "API token",
      fields: object({ token: string({ minLength: 1 }) }),
    }),
    // Todoist has no dynamic client registration: the connect page asks for an app's client.
    oauth: oauth2({
      authorizationUrl: "https://app.todoist.com/oauth/authorize",
      tokenUrl: "https://api.todoist.com/oauth/access_token",
      tokenEndpointAuthMethod: "client_secret_post",
      scopeSeparator: ",",
      scopes: ["data:read_write", "data:delete", "project:delete"],
    }),
  },
  async health({ account, fetch, signal }) {
    const token = account.method === "oauth" ? account.fields.access_token : account.fields.token
    const response = await fetch("https://api.todoist.com/api/v1/user", {
      signal,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    })
    const me = await decodeJson(response, TodoistUser)
    return { accountInfo: { externalId: me.id, username: me.full_name } }
  },
})

/** The bearer token a Todoist account sends, whichever way it was connected. */
export const todoistToken = (account: { method: "token"; fields: { token: string } } | { method: "oauth"; fields: { access_token: string } }) =>
  account.method === "oauth" ? account.fields.access_token : account.fields.token

// An Android phone running HC Webhook (Health Connect → webhook). It holds no credential: the
// account only names the device so Executor can attach the webhook subscription to it.
// Deliveries are checked against the subscription's generated secret, sent as a header.
export const hcPhone = defineProvider({
  name: "HC Webhook phone",
  auth: {
    device: secrets({
      label: "Phone running HC Webhook",
      fields: object({
        device: plain(string({ title: "Phone name", description: "Any name, such as Pixel 8", minLength: 1 })),
      }),
    }),
  },
})

// An iPhone running Health Auto Export, which posts Apple Health data to a REST endpoint. Like the
// Android phone it holds no credential; Executor allows one webhook per source account and app,
// so the iPhone needs a provider of its own.
export const iphone = defineProvider({
  name: "Health Auto Export iPhone",
  auth: {
    device: secrets({
      label: "iPhone running Health Auto Export",
      fields: object({
        device: plain(string({ title: "iPhone name", description: "Any name, such as iPhone 16", minLength: 1 })),
      }),
    }),
  },
})
