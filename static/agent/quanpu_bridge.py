"""Optional single-provider bridge for https://quanpu.wang/tools/agent/.
Python 3.10+. Run in a terminal, enter the full HTTPS endpoint and API key.
The local session token replaces the provider key in the page. Ctrl+C exits.
"""
import getpass
import http.client
import json
import secrets
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ORIGIN = "https://quanpu.wang"
HOST = "127.0.0.1:18761"
LIMIT = 4 * 1024 * 1024


class Bridge(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, mime="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", ORIGIN)
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers",
                         "content-type, authorization, x-api-key, anthropic-version, anthropic-dangerous-direct-browser-access")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()

    def valid(self):
        return (self.headers.get("Origin") == ORIGIN and self.headers.get("Host") == HOST
                and self.path == "/v1/" + self.server.route)

    def do_OPTIONS(self):
        self.reply(204 if self.valid() else 403)

    def do_POST(self):
        if not self.valid():
            return self.reply(403)
        claude = self.server.route == "messages"
        supplied = self.headers.get("x-api-key" if claude else "Authorization", "")
        expected = ("" if claude else "Bearer ") + self.server.token
        if not secrets.compare_digest(supplied.encode(), expected.encode()):
            return self.reply(401)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= LIMIT or self.headers.get_content_type() != "application/json":
                return self.reply(413)
            self.connection.settimeout(30)
            payload = self.rfile.read(length)
            if not isinstance(json.loads(payload), dict):
                return self.reply(400)
        except (ValueError, OSError):
            return self.reply(400)
        headers = {"Content-Type": "application/json"}
        if claude:
            headers.update({"x-api-key": self.server.key, "anthropic-version": "2023-06-01"})
        else:
            headers["Authorization"] = "Bearer " + self.server.key
        target = self.server.target
        upstream = http.client.HTTPSConnection(target.hostname, target.port or 443, timeout=120)
        started = False
        try:
            upstream.request("POST", target.path, body=payload, headers=headers)
            response = upstream.getresponse()
            if response.status != 200:
                return self.reply(response.status if 400 <= response.status < 600 else 502)
            mime = response.headers.get_content_type()
            if mime not in ("application/json", "text/event-stream"):
                return self.reply(502)
            started = True
            self.reply(200, mime)
            while chunk := response.read1(16384):
                self.wfile.write(chunk)
        except (OSError, ValueError, http.client.HTTPException):
            if not started:
                self.reply(502)
        finally:
            upstream.close()


def main():
    target = urllib.parse.urlsplit(input("供应商完整 HTTPS 接口地址（含 /chat/completions、/responses 或 /messages）: ").strip())
    route = next((r for r in ("chat/completions", "responses", "messages") if target.path.endswith("/" + r)), None)
    if (target.scheme != "https" or not target.hostname or target.username is not None
            or target.query or target.fragment or not route):
        raise SystemExit("地址无效，请填写不含凭据和查询参数的完整 HTTPS 地址。")
    print("请核对上游域名", target.hostname)
    key = getpass.getpass("供应商 API Key（输入不回显）: ").strip()
    if not key or not key.isascii() or not key.isprintable():
        raise SystemExit("无效密钥")
    with ThreadingHTTPServer(("127.0.0.1", 18761), Bridge) as server:
        server.target, server.key, server.route = target, key, route
        server.token = secrets.token_urlsafe(24)
        print("在网页选择「本机转接」及对应协议，填写模型 ID。")
        print("API Key 一栏仅填写以下临时口令，按 Ctrl+C 结束服务。")
        print(server.token)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
