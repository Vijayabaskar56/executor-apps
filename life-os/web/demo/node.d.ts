// The demo generator runs on Node, but the page project does not depend on @types/node.
// These are the only Node calls it makes, typed just enough for tsc.

declare module "node:fs" {
  export function mkdirSync(path: string, options: { recursive: true }): void
  export function writeFileSync(path: string, text: string): void
}

declare module "node:path" {
  export function dirname(path: string): string
  export function join(...parts: string[]): string
}

declare module "node:url" {
  export function fileURLToPath(url: string | URL): string
}
