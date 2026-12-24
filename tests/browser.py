"""Run real browser bundles against a local HTTP fixture."""
import argparse
import functools
import http.server
import json
import pathlib
import shutil
import subprocess
import tempfile
import threading
from email import policy
from email.parser import BytesParser

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIME_ENTRY = pathlib.Path(subprocess.check_output(
    ["node", "-p", "require.resolve('mime/lite')"], cwd=ROOT, text=True
).strip()).relative_to(ROOT).as_posix()
finished = threading.Event()
results = []
uploads = []


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/mime-entry":
            self.send_response(302)
            self.send_header("Location", "/" + MIME_ENTRY)
            self.end_headers()
            return
        super().do_GET()

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        if self.path == "/upload":
            message = BytesParser(policy=policy.default).parsebytes(
                ("Content-Type: " + self.headers["Content-Type"] + "\r\n\r\n").encode()
                + body
            )
            fields = {part.get_param("name", header="content-disposition"): part
                      for part in message.iter_parts()}
            valid = (
                fields.get("purpose") is not None
                and fields["purpose"].get_content().strip() == "avatar"
                and fields.get("avatar") is not None
                and fields["avatar"].get_filename() == "avatar.original.png"
                and fields["avatar"].get_content_type() == "image/png"
                and fields["avatar"].get_payload(decode=True).startswith(b"\x89PNG\r\n\x1a\n")
            )
            uploads.append(valid)
            self.send_response(200 if valid else 422)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"ok": valid}).encode())
        elif self.path == "/result":
            results.append(json.loads(body))
            self.send_response(200)
            self.end_headers()
            finished.set()
        else:
            self.send_error(404)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--bundle", choices=["development", "production-umd"], default="development")
    args = parser.parse_args()
    chrome = shutil.which("google-chrome") or shutil.which("chromium")
    if not chrome:
        raise SystemExit("Chrome/Chromium is required for the browser smoke test")
    handler = functools.partial(Handler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        with tempfile.TemporaryDirectory() as profile, tempfile.TemporaryFile() as log:
            browser = subprocess.Popen([
                chrome, "--headless", "--disable-dev-shm-usage",
                "--no-first-run", "--no-default-browser-check",
                "--user-data-dir=" + profile,
                f"http://127.0.0.1:{server.server_port}/tests/browser.html?bundle={args.bundle}",
            ], stdout=log, stderr=log)
            try:
                if not finished.wait(60):
                    log.seek(0)
                    print(log.read().decode(errors="replace"))
                    raise AssertionError("Browser did not report a result within 60 seconds")
                print(json.dumps(results, indent=2))
                assert results[0]["ok"], results[0]
                assert uploads == [True], uploads
            finally:
                browser.terminate()
                try:
                    browser.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    browser.kill()
                    browser.wait()
                server.shutdown()


if __name__ == "__main__":
    main()
