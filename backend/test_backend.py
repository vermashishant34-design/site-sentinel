import asyncio
import hashlib
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent))
import backend  # noqa: E402


class TestFirstPassBackend(unittest.TestCase):
    def setUp(self):
        backend.VERIFY_TOKENS.clear()
        backend.VERIFIED.clear()
        backend.SCANS.clear()
        backend._RATE_BUCKETS.clear()
        self.client = TestClient(backend.app)

    def test_health_and_security_headers(self):
        resp = self.client.get("/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json(), {"status": "ok"})
        self.assertEqual(resp.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(resp.headers.get("x-frame-options"), "DENY")

    def test_ssrf_blocks_localhost_and_private_ips(self):
        for bad in (
            "localhost",
            "127.0.0.1",
            "0.0.0.0",
            "::1",
            "::ffff:127.0.0.1",
            "fd00::1",
            "169.254.169.254",
            "10.0.0.1",
            "internal.local",
            "metadata.google.internal",
            "file:///etc/passwd",
            "ftp://example.com",
            "gopher://example.com",
        ):
            resp = self.client.post("/verify/start", json={"domain": bad})
            self.assertEqual(resp.status_code, 400, f"Expected 400 for {bad}")

    def test_public_domain_allowed_for_verify_start(self):
        fake_addrinfo = [(2, 1, 6, "", ("93.184.216.34", 0))]
        with patch("backend.socket.getaddrinfo", return_value=fake_addrinfo):
            resp = self.client.post("/verify/start", json={"domain": "https://example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["domain"], "example.com")

    def test_ssrf_blocks_dns_rebinding_during_verify_check(self):
        public_info = [(2, 1, 6, "", ("93.184.216.34", 0))]
        private_info = [(2, 1, 6, "", ("127.0.0.1", 0))]
        backend.VERIFY_TOKENS["rebind.example.com"] = "pentest-verify=tok"
        # First call (at endpoint entry) returns public IP; second call (right before HTTP) returns private IP
        with patch("backend.socket.getaddrinfo", side_effect=[public_info, private_info]), \
             patch("dns.resolver.Resolver.resolve", side_effect=backend.dns.resolver.NoAnswer()):
            resp = self.client.post("/verify/check", json={"domain": "rebind.example.com"})
        self.assertEqual(resp.status_code, 400)
        self.assertIn("restricted", resp.json()["detail"].lower())

    def test_verify_check_does_not_follow_redirects_or_leak_timeout(self):
        public_info = [(2, 1, 6, "", ("93.184.216.34", 0))]
        backend.VERIFY_TOKENS["redir.example.com"] = "pentest-verify=tok"

        class GoodPeerStream:
            def get_extra_info(self, name):
                return ("93.184.216.34", 443) if name == "peername" else None

        class FakeStreamResp:
            status_code = 302
            extensions = {"network_stream": GoodPeerStream()}

            async def aiter_bytes(self):
                if False:
                    yield b""

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

        class FakeClient:
            def __init__(self, **kwargs):
                assert kwargs.get("follow_redirects") is False
                assert kwargs.get("timeout") == 10

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            def stream(self, method, url):
                return FakeStreamResp()

        with patch("backend.socket.getaddrinfo", return_value=public_info), \
             patch("dns.resolver.Resolver.resolve", side_effect=backend.dns.resolver.NoAnswer()), \
             patch("backend.httpx.AsyncClient", FakeClient):
            resp = self.client.post("/verify/check", json={"domain": "redir.example.com"})
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(resp.json()["verified"])

    def test_verify_check_blocks_unapproved_peer_ip_and_oversized_stream(self):
        public_info = [(2, 1, 6, "", ("93.184.216.34", 0))]
        backend.VERIFY_TOKENS["peer.example.com"] = "pentest-verify=tok"

        class BadPeerStream:
            def get_extra_info(self, name):
                return ("127.0.0.1", 443) if name == "peername" else None

        class BadPeerResp:
            status_code = 200
            extensions = {"network_stream": BadPeerStream()}

            async def aiter_bytes(self):
                yield b"pentest-verify=tok"

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

        class BadPeerClient:
            def __init__(self, **kwargs):
                pass

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            def stream(self, method, url):
                return BadPeerResp()

        with patch("backend.socket.getaddrinfo", return_value=public_info), \
             patch("dns.resolver.Resolver.resolve", side_effect=backend.dns.resolver.NoAnswer()), \
             patch("backend.httpx.AsyncClient", BadPeerClient):
            resp = self.client.post("/verify/check", json={"domain": "peer.example.com"})
        self.assertEqual(resp.status_code, 400)

        class GoodPeerStream:
            def get_extra_info(self, name):
                return ("93.184.216.34", 443) if name == "peername" else None

        class OversizedResp:
            status_code = 200
            extensions = {"network_stream": GoodPeerStream()}

            async def aiter_bytes(self):
                yield b"A" * 5000

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

        class OversizedClient:
            def __init__(self, **kwargs):
                pass

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            def stream(self, method, url):
                return OversizedResp()

        with patch("backend.socket.getaddrinfo", return_value=public_info), \
             patch("dns.resolver.Resolver.resolve", side_effect=backend.dns.resolver.NoAnswer()), \
             patch("backend.httpx.AsyncClient", OversizedClient):
            resp = self.client.post("/verify/check", json={"domain": "peer.example.com"})
        self.assertEqual(resp.status_code, 400)

        class MissingPeerResp:
            status_code = 200
            extensions = {}

            async def aiter_bytes(self):
                yield b"pentest-verify=tok"

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

        class MissingPeerClient:
            def __init__(self, **kwargs):
                pass

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            def stream(self, method, url):
                return MissingPeerResp()

        with patch("backend.socket.getaddrinfo", return_value=public_info), \
             patch("dns.resolver.Resolver.resolve", side_effect=backend.dns.resolver.NoAnswer()), \
             patch("backend.httpx.AsyncClient", MissingPeerClient):
            resp = self.client.post("/verify/check", json={"domain": "peer.example.com"})
        self.assertEqual(resp.status_code, 400)

    def test_ssrf_blocks_dns_resolving_to_private_ip(self):
        fake_addrinfo = [(2, 1, 6, "", ("127.0.0.1", 0))]
        with patch("backend.socket.getaddrinfo", return_value=fake_addrinfo):
            resp = self.client.post("/verify/start", json={"domain": "rebind.example.com"})
            self.assertEqual(resp.status_code, 400)
            self.assertIn("restricted", resp.json()["detail"].lower())

    def test_scan_fails_closed_when_egress_proxy_required_but_missing(self):
        fake_addrinfo = [(2, 1, 6, "", ("93.184.216.34", 0))]
        with patch.dict(
            backend.os.environ,
            {"REQUIRE_EGRESS_PROXY": "true", "EGRESS_PROXY_URL": ""},
            clear=False,
        ), patch("backend.socket.getaddrinfo", return_value=fake_addrinfo):
            resp = self.client.post("/scan", json={"domain": "example.com"})
        self.assertEqual(resp.status_code, 503)
        self.assertIn("egress", resp.json()["detail"].lower())

    def test_scan_fails_closed_when_egress_proxy_unreachable(self):
        with patch.dict(
            backend.os.environ,
            {"REQUIRE_EGRESS_PROXY": "true", "EGRESS_PROXY_URL": "http://egress-proxy:3128"},
            clear=False,
        ), patch("backend.socket.create_connection", side_effect=OSError("connection refused")):
            resp = self.client.post("/scan", json={"domain": "example.com"})
        self.assertEqual(resp.status_code, 503)
        self.assertIn("unreachable", resp.json()["detail"].lower())

    def test_recon_disables_redirects_raw_tcp_and_non_proxy_subprocesses(self):
        with patch.object(backend.P, "active_auth_headers", return_value={}):
            c = backend.P.client()
            self.assertFalse(c.follow_redirects)

        with patch.dict(backend.os.environ, {"REQUIRE_EGRESS_PROXY": "true"}, clear=False):
            with self.assertRaises(RuntimeError):
                backend.P.tls_cert("example.com")
            for blocked_cmd in (
                ["nmap", "example.com"],
                ["curl", "https://example.com"],
                ["unknown-tool", "example.com"],
                ["/usr/bin/nmap", "example.com"],
            ):
                res = asyncio.run(backend.P.run_cmd(blocked_cmd))
                self.assertFalse(res["ok"])
                self.assertTrue(res.get("disabled_by_policy"))

            with patch.object(backend.P, "_ALLOWED_PROXY_SUBPROCESSES", frozenset({"approved-tool"})), \
                 patch.object(backend.P, "tool_available", return_value=False):
                allowed_res = asyncio.run(backend.P.run_cmd(["approved-tool", "example.com"]))
                self.assertFalse(allowed_res.get("disabled_by_policy", False))
                self.assertIn("not installed", allowed_res["error"])

        with patch.dict(backend.os.environ, {"REQUIRE_EGRESS_PROXY": "false"}, clear=False), \
             patch.object(backend.P, "tool_available", return_value=False):
            off_res = asyncio.run(backend.P.run_cmd(["nmap", "example.com"]))
            self.assertFalse(off_res.get("disabled_by_policy", False))
            self.assertIn("not installed", off_res["error"])

    def test_client_fails_closed_without_proxy_url_and_dns_records_reports_errors(self):
        with patch.dict(
            backend.os.environ,
            {"REQUIRE_EGRESS_PROXY": "true", "EGRESS_PROXY_URL": ""},
            clear=False,
        ), patch.object(backend.P, "active_auth_headers", return_value={}):
            with self.assertRaises(RuntimeError):
                backend.P.client()

        with patch.dict(
            backend.os.environ,
            {"REQUIRE_EGRESS_PROXY": "true", "DNS_RESOLVER_HOST": "172.24.0.53"},
            clear=False,
        ), patch.object(backend.P, "guard", return_value=None), \
             patch.object(backend.P, "_program", return_value="test-prog"), \
             patch.object(backend.P, "record_scan"), \
             patch("dns.resolver.Resolver.resolve", side_effect=backend.dns.resolver.LifetimeTimeout()):
            res = backend.P.dns_records("example.com")
        self.assertIn("errors", res)
        self.assertEqual(res["errors"]["A"], "DNS resolver error")
        self.assertEqual(res["error"], "DNS resolver unavailable")

    def test_verify_check_fails_closed_on_missing_or_malformed_proxy_url(self):
        backend.VERIFY_TOKENS["proxytest.example.com"] = "pentest-verify=tok"
        for bad_proxy in (
            "",
            "ftp://egress-proxy:3128",
            "not-a-url",
            "http://egress-proxy",
            "http://user:pass@egress-proxy:3128",
            "http://egress-proxy:3128?x=1",
            "http://egress-proxy:3128#frag",
            "http://egress-proxy:3128\n",
        ):
            with patch.dict(
                backend.os.environ,
                {"REQUIRE_EGRESS_PROXY": "true", "EGRESS_PROXY_URL": bad_proxy},
                clear=False,
            ), patch.object(backend, "_resolve_public_ips", return_value={"93.184.216.34"}), \
                 patch("dns.resolver.Resolver.resolve", side_effect=backend.dns.resolver.NoAnswer()):
                resp = self.client.post("/verify/check", json={"domain": "proxytest.example.com"})
            self.assertEqual(resp.status_code, 503, f"Expected 503 for {bad_proxy!r}")

        with patch.dict(
            backend.os.environ,
            {"REQUIRE_EGRESS_PROXY": "true", "EGRESS_PROXY_URL": "http://egress-proxy:3128"},
            clear=False,
        ), patch.object(backend, "_resolve_public_ips", return_value={"93.184.216.34"}), \
             patch("dns.resolver.Resolver.resolve", side_effect=backend.dns.resolver.NoAnswer()), \
             patch("backend.socket.getaddrinfo", side_effect=OSError("network down")):
            resp = self.client.post("/verify/check", json={"domain": "proxytest.example.com"})
        self.assertEqual(resp.status_code, 503)

    def test_dns_nonameservers_returns_503_and_partial_dns_records_preserved(self):
        with patch.dict(
            backend.os.environ,
            {"REQUIRE_EGRESS_PROXY": "true", "DNS_RESOLVER_HOST": "172.24.0.53"},
            clear=False,
        ), patch("dns.resolver.Resolver.resolve", side_effect=backend.dns.resolver.NoNameservers()):
            resp = self.client.post("/verify/start", json={"domain": "example.com"})
        self.assertEqual(resp.status_code, 503)

        class FakeAnswer:
            def __init__(self, val):
                self._val = val

            def to_text(self):
                return self._val

        def partial_resolve(target, rtype):
            if rtype == "A":
                return [FakeAnswer("93.184.216.34")]
            if rtype == "AAAA":
                raise backend.dns.resolver.LifetimeTimeout()
            raise backend.dns.resolver.NoAnswer()

        with patch.dict(
            backend.os.environ,
            {"REQUIRE_EGRESS_PROXY": "true", "DNS_RESOLVER_HOST": "172.24.0.53"},
            clear=False,
        ), patch.object(backend.P, "guard", return_value=None), \
             patch.object(backend.P, "_program", return_value="test-prog"), \
             patch.object(backend.P, "record_scan"), \
             patch("dns.resolver.Resolver.resolve", side_effect=partial_resolve):
            res = backend.P.dns_records("example.com")
        self.assertEqual(res["records"]["A"], ["93.184.216.34"])
        self.assertEqual(res["records"]["AAAA"], [])
        self.assertIn("AAAA", res["errors"])
        self.assertNotIn("error", res)

    def test_scan_requires_domain_verification(self):
        fake_addrinfo = [(2, 1, 6, "", ("93.184.216.34", 0))]
        with patch("backend.socket.getaddrinfo", return_value=fake_addrinfo):
            resp = self.client.post("/scan", json={"domain": "example.com"})
        self.assertEqual(resp.status_code, 403)
        self.assertIn("not verified", resp.json()["detail"].lower())

    def test_unknown_scan_returns_404(self):
        resp = self.client.get("/scan/doesnotexist", headers={"X-Scan-Token": "any"})
        self.assertEqual(resp.status_code, 404)

    def test_scan_access_requires_valid_token(self):
        backend.SCANS["auth1"] = {
            "scan_id": "auth1",
            "_token_hash": hashlib.sha256(b"secret-tok").hexdigest(),
            "status": "done",
            "domain": "example.com",
        }
        self.assertEqual(self.client.get("/scan/auth1").status_code, 401)
        self.assertEqual(self.client.get("/scan/auth1/export").status_code, 401)
        self.assertEqual(
            self.client.get("/scan/auth1", headers={"X-Scan-Token": "wrong"}).status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/scan/auth1/export", headers={"X-Scan-Token": "wrong"}).status_code,
            403,
        )
        ok_resp = self.client.get("/scan/auth1", headers={"X-Scan-Token": "secret-tok"})
        self.assertEqual(ok_resp.status_code, 200)
        self.assertNotIn("_token_hash", ok_resp.json())

    def test_export_blocked_while_running(self):
        backend.VERIFIED.add("example.com")
        backend.SCANS["abc123"] = {
            "scan_id": "abc123",
            "_token_hash": hashlib.sha256(b"tok123").hexdigest(),
            "status": "running",
            "domain": "example.com",
        }
        resp = self.client.get("/scan/abc123/export", headers={"X-Scan-Token": "tok123"})
        self.assertEqual(resp.status_code, 409)

    def test_posture_calculation_variants(self):
        self.assertEqual(
            backend._compute_posture("error", {"critical": 0}, 0, 0),
            "Scan failed",
        )
        self.assertEqual(
            backend._compute_posture("incomplete", {"critical": 1}, 1, 3),
            "Scan incomplete",
        )
        self.assertEqual(
            backend._compute_posture("done", {"critical": 1, "high": 0}, 0, 5),
            "Critical issues found",
        )
        self.assertEqual(
            backend._compute_posture("done", {"critical": 0, "high": 2}, 0, 5),
            "High-risk issues found",
        )
        self.assertEqual(
            backend._compute_posture("done", {"critical": 0, "high": 0, "medium": 1}, 0, 5),
            "Issues requiring attention",
        )
        self.assertEqual(
            backend._compute_posture("done", {"critical": 0, "high": 0, "medium": 0, "low": 0, "info": 2}, 0, 5),
            "No issues detected in completed checks",
        )

    def test_progress_never_100_until_done(self):
        steps = [
            {"id": "1", "label": "1", "status": "completed", "detail": None},
            {"id": "2", "label": "2", "status": "completed", "detail": None},
            {"id": "3", "label": "3", "status": "completed", "detail": None},
            {"id": "4", "label": "4", "status": "completed", "detail": None},
            {"id": "5", "label": "5", "status": "completed", "detail": None},
        ]
        self.assertLess(backend._calculate_progress(steps, "running"), 100)
        self.assertEqual(backend._calculate_progress(steps, "done"), 100)

    def test_full_scan_with_critical_findings_and_export(self):
        backend.VERIFIED.add("example.com")
        scan_id = "testcrit1"
        backend.SCANS[scan_id] = {
            "scan_id": scan_id,
            "_token_hash": hashlib.sha256(b"crit-tok").hexdigest(),
            "status": "queued",
            "domain": "example.com",
            "out_of_scope": [],
            "progress": 0,
            "steps": backend._initial_steps(),
            "logs": [],
            "routes_discovered": 0,
            "routes_list": [],
            "checks_completed": 0,
            "checks_failed": 0,
            "checks_skipped": 0,
            "findings": [],
            "explained": [],
            "severity_counts": {"critical": 0, "high": 0, "medium": 0, "low": 0, "info": 0},
            "posture": "Scan incomplete",
            "report": None,
            "error": None,
            "timestamp": "",
        }

        fake_summary = {
            "check_results": {
                "resolving_domain": "completed",
                "crawling_routes": "completed",
                "exposed_secrets": "completed",
                "access_control": "completed",
            },
            "content": [{"path": "/login"}, {"path": "/api/health"}],
            "endpoints": ["https://example.com/search?q=1"],
            "active_candidates": {
                "confirmed_xss": [
                    {
                        "parameter": "q",
                        "url": "https://example.com/search?q=1",
                        "payload": "<script>alert(1)</script>",
                    }
                ]
            },
            "nuclei": [],
            "js_secrets": [],
            "deep_secrets": [],
            "headers": {"missing": []},
        }

        async def fake_recon(target, active_scan=False, progress_cb=None):
            if progress_cb:
                for sid in ("resolving_domain", "crawling_routes", "exposed_secrets", "access_control"):
                    await progress_cb("step_start", {"step": sid, "message": f"Starting {sid}"})
                    await progress_cb("step_done", {"step": sid, "status": "completed", "routes_discovered": 3, "message": f"Done {sid}"})
            return {"target": target, "consolidated": True}

        with patch.object(backend.P, "set_scope"), \
             patch.object(backend.P, "run_full_recon", side_effect=fake_recon), \
             patch.object(backend.P, "generate_report", return_value={"markdown": "# Report"}), \
             patch.object(backend.P, "latest_by_tool", return_value=[{"parsed": fake_summary}]):
            asyncio.run(backend._run_scan(scan_id, "example.com", [], True))

        res = self.client.get(f"/scan/{scan_id}", headers={"X-Scan-Token": "crit-tok"}).json()
        self.assertEqual(res["status"], "done")
        self.assertEqual(res["progress"], 100)
        self.assertEqual(res["posture"], "Critical issues found")
        self.assertEqual(res["severity_counts"]["critical"], 1)
        self.assertEqual(res["routes_discovered"], 3)
        self.assertEqual(res["checks_completed"], 5)
        self.assertEqual(len(res["findings"]), 1)

        exp = self.client.get(f"/scan/{scan_id}/export", headers={"X-Scan-Token": "crit-tok"})
        self.assertEqual(exp.status_code, 200)
        exp_json = exp.json()
        self.assertEqual(exp_json["target"], "example.com")
        self.assertEqual(exp_json["posture"], "Critical issues found")
        self.assertEqual(len(exp_json["findings"]), 1)


if __name__ == "__main__":
    unittest.main()
