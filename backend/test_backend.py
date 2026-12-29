import asyncio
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
        self.client = TestClient(backend.app)

    def test_scan_requires_domain_verification(self):
        resp = self.client.post("/scan", json={"domain": "example.com"})
        self.assertEqual(resp.status_code, 403)
        self.assertIn("not verified", resp.json()["detail"].lower())

    def test_unknown_scan_returns_404(self):
        resp = self.client.get("/scan/doesnotexist")
        self.assertEqual(resp.status_code, 404)

    def test_export_blocked_while_running(self):
        backend.VERIFIED.add("example.com")
        backend.SCANS["abc123"] = {
            "scan_id": "abc123",
            "status": "running",
            "domain": "example.com",
        }
        resp = self.client.get("/scan/abc123/export")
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

        res = self.client.get(f"/scan/{scan_id}").json()
        self.assertEqual(res["status"], "done")
        self.assertEqual(res["progress"], 100)
        self.assertEqual(res["posture"], "Critical issues found")
        self.assertEqual(res["severity_counts"]["critical"], 1)
        self.assertEqual(res["routes_discovered"], 3)
        self.assertEqual(res["checks_completed"], 5)
        self.assertEqual(len(res["findings"]), 1)

        exp = self.client.get(f"/scan/{scan_id}/export")
        self.assertEqual(exp.status_code, 200)
        exp_json = exp.json()
        self.assertEqual(exp_json["target"], "example.com")
        self.assertEqual(exp_json["posture"], "Critical issues found")
        self.assertEqual(len(exp_json["findings"]), 1)


if __name__ == "__main__":
    unittest.main()
