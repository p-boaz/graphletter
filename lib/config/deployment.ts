// The public build serves reference material and fixed samples. Only a self-hosted
// installation that opts in at build time should offer a private workspace.
export function workspaceEnabled(): boolean {
  return process.env.NEXT_PUBLIC_GRAPHLETTER_WORKSPACE === "enabled";
}

export const FORMER_ACCOUNTS_URL = "/privacy#former-accounts";
