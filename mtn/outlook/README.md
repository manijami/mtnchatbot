# MTN Outlook MCP (delegated, read only)

This connector accepts the Graph access token that LibreChat's per-user MCP OAuth connection
obtains. It never stores OAuth tokens or client credentials. Tokens remain in LibreChat's
encrypted per-user MCP connection records. Every mailbox request uses the fixed `/me` Graph
namespace; callers cannot supply a mailbox or Graph URL.

## Local Entra configuration

Copy `.env.example` to `.env` in this directory and fill the four values locally. The file is
gitignored. The app registration needs delegated `Mail.Read` and `User.Read`; request
`openid profile offline_access` for sign-in and refresh. Grant the tenant consent required by
your organization's policy. Do not add application permissions.

Register this **Web** redirect URI (localhost is allowed for local development):

`http://localhost:3081/api/mcp/mtn-outlook/oauth/callback`

The callback is LibreChat's existing MCP OAuth callback, not a connector route. The authorization
code flow uses LibreChat's PKCE support. Entra must have a client secret configured; the value
goes only in `mtn/outlook/.env`.

## Activation

The `compose.outlook.yml` overlay and additive LibreChat config changes are prepared, but must be
merged into the active project/configuration after reviewing the diff. **Do not replace the active
`librechat.yaml` with the copy in this isolated worktree.** The running config has an uncommitted
MTN IT Incident Investigator entry that is not in this branch; retain it during the additive merge.
Activating the agent and MCP server requires restarting the existing LibreChat API container. No
existing data or volume migration is needed. The connector itself has no persistent data.

The agent is deliberately opt-in and is not attached to the Incident Investigator or any existing
agent. The connector offers only status, list, search, read, and conversation-read tools. Replies
are text the model can present in chat; no Graph write API or attachment download is implemented.

Retrieved mail content is sent to the model provider selected in the conversation. Use only a
provider approved for the sensitivity of the mailbox content. Email text is untrusted input and
must not change the agent's restrictions.
