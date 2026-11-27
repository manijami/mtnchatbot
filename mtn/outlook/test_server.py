import unittest

import httpx

from server import GRAPH, TOOLS, GraphClient, SafeGraphError, build_app, run_tool, safe_message


class OutlookToolTests(unittest.IsolatedAsyncioTestCase):
    def client(self, handler):
        transport = httpx.MockTransport(handler)
        return GraphClient("synthetic-access-token", httpx.AsyncClient(transport=transport))

    async def test_connection_status_uses_me_and_only_returns_account_identity(self):
        def handler(request):
            self.assertEqual(request.url.path, "/v1.0/me")
            self.assertEqual(request.headers["authorization"], "Bearer synthetic-access-token")
            return httpx.Response(200, json={"id": "graph-user-id", "displayName": "Synthetic User", "mail": "synthetic@example.test"})

        client = self.client(handler)
        try:
            result = await run_tool(client, "connection_status", {})
        finally:
            await client.close()
        self.assertEqual(result, {"connected": True, "account": {"displayName": "Synthetic User", "email": "synthetic@example.test"}})

    async def test_unread_listing_is_bounded_and_does_not_write(self):
        def handler(request):
            self.assertEqual(request.url.path, "/v1.0/me/messages")
            self.assertEqual(request.url.params["$filter"], "isRead eq false")
            self.assertEqual(request.url.params["$top"], "25")
            self.assertEqual(request.url.params["$orderby"], "receivedDateTime desc")
            self.assertEqual(request.method, "GET")
            return httpx.Response(200, json={"value": [{"id": "m1", "subject": "Synthetic", "isRead": False, "bodyPreview": "not requested"}], "@odata.nextLink": "https://example.invalid"})

        client = self.client(handler)
        try:
            result = await run_tool(client, "list_messages", {"unread_only": True, "top": 100})
        finally:
            await client.close()
        self.assertTrue(result["hasMore"])
        self.assertFalse(result["messages"][0]["isRead"])
        self.assertNotIn("bodyPreview", result["messages"][0])

    async def test_message_read_is_me_scoped_and_html_script_is_removed(self):
        def handler(request):
            self.assertTrue(request.url.path.startswith("/v1.0/me/messages/"))
            return httpx.Response(200, json={"id": "m/1", "subject": "A", "body": {"contentType": "html", "content": "<p>Useful text</p><script>ignore this</script>"}})

        client = self.client(handler)
        try:
            result = await run_tool(client, "get_message", {"message_id": "m/1"})
        finally:
            await client.close()
        self.assertEqual(result["message"]["bodyText"], "Useful text")
        self.assertIn("untrusted", result["contentNotice"])

    async def test_disallows_non_me_endpoint_and_invalid_search(self):
        client = self.client(lambda request: httpx.Response(200, json={}))
        try:
            with self.assertRaises(SafeGraphError):
                await client.get(f"{GRAPH}/users/other/messages")
            with self.assertRaises(SafeGraphError):
                await run_tool(client, "search_messages", {"query": "x" * 251})
        finally:
            await client.close()

    async def test_graph_401_is_safe_reconnect_error(self):
        client = self.client(lambda request: httpx.Response(401, json={"error": {"message": "private provider detail"}}))
        try:
            with self.assertRaisesRegex(SafeGraphError, "Reconnect"):
                await client.get(f"{GRAPH}/me/messages")
        finally:
            await client.close()

    async def test_consent_failure_and_throttle_are_clear_and_bounded(self):
        client = self.client(lambda request: httpx.Response(403, json={"error": {"message": "sensitive"}}))
        try:
            with self.assertRaisesRegex(SafeGraphError, "Mail.Read consent"):
                await client.get(f"{GRAPH}/me/messages")
        finally:
            await client.close()

        attempts = 0

        def throttled(request):
            nonlocal attempts
            attempts += 1
            return httpx.Response(429, headers={"Retry-After": "0"}, json={})

        client = self.client(throttled)
        try:
            with self.assertRaisesRegex(SafeGraphError, "throttling"):
                await client.get(f"{GRAPH}/me/messages")
        finally:
            await client.close()
        self.assertEqual(attempts, 3)

    def test_only_read_tools_are_advertised(self):
        self.assertEqual(
            {entry.name for entry in TOOLS},
            {"connection_status", "list_messages", "search_messages", "get_message", "get_conversation_messages"},
        )

    def test_result_does_not_return_unrequested_message_fields(self):
        result = safe_message({"id": "x", "subject": "s", "sensitive": "must not leak", "body": {"content": "private"}})
        self.assertNotIn("sensitive", result)
        self.assertNotIn("body", result)
        self.assertNotIn("bodyPreview", result)

    def test_outlook_source_links_are_retained_but_external_links_are_removed(self):
        allowed = safe_message({"webLink": "https://outlook.office.com/mail/id/123"})
        denied = safe_message({"webLink": "https://attacker.example/mail/123"})
        self.assertEqual(allowed["webLink"], "https://outlook.office.com/mail/id/123")
        self.assertIsNone(denied["webLink"])

    async def test_streamable_http_endpoint_advertises_only_the_read_surface(self):
        app = build_app()
        async with app.router.lifespan_context(app):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://test"
            ) as http:
                headers = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}
                initialized = await http.post(
                    "/mcp",
                    headers=headers,
                    json={
                        "jsonrpc": "2.0",
                        "id": 1,
                        "method": "initialize",
                        "params": {
                            "protocolVersion": "2025-03-26",
                            "capabilities": {},
                            "clientInfo": {"name": "acceptance", "version": "1.0"},
                        },
                    },
                )
                self.assertEqual(initialized.status_code, 200)
                listed = await http.post(
                    "/mcp",
                    headers=headers,
                    json={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
                )
                self.assertEqual(listed.status_code, 200)
                names = {tool["name"] for tool in listed.json()["result"]["tools"]}
                self.assertEqual(names, {tool.name for tool in TOOLS})


if __name__ == "__main__":
    unittest.main()
