"""Optional single-provider bridge for https://quanpu.wang/tools/agent/.
Python 3.10+. Run in a terminal, enter the full HTTPS endpoint and API key.
The local session token replaces the provider key in the page. Ctrl+C exits.
"""
import argparse
import os
import getpass
import http.client
import json
import secrets
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ORIGIN = "https://quanpu.wang"
HOST = "127.0.0.1:18761"
LIMIT = 4 * 1024 * 1024


def ark_endpoints(project):
    """Optional management lookup. Credentials never come from the browser."""
    import volcenginesdkark as ark
    import volcenginesdkcore as core
    config = core.Configuration()
    config.ak = os.environ["VOLCENGINE_ACCESS_KEY"]
    config.sk = os.environ["VOLCENGINE_SECRET_KEY"]
    config.session_token = os.getenv("VOLCENGINE_SESSION_TOKEN", "")
    config.region = "cn-beijing"
    api = ark.ARKApi(core.ApiClient(config))
    items = []
    for page in range(1, 101):
        result = api.list_endpoints(ark.ListEndpointsRequest(
            page_size=100, page_number=page, project_name=project), _request_timeout=10)
        for item in result.items or []:
            if item.id:
                items.append({"id": item.id, "name": item.name or "推理接入点"})
        if not result.items or page * 100 >= result.total_count:
            return items
    raise ValueError("Too many endpoint pages")


class Bridge(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, mime="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", ORIGIN)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers",
                         "content-type, authorization, x-api-key, anthropic-version, anthropic-dangerous-direct-browser-access")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()

    def valid(self, method):
        if self.headers.get("Origin") != ORIGIN or self.headers.get("Host") != HOST:
            return False
        if method == "POST":
            return self.path == "/v1/" + self.server.route
        path, _, query = self.path.partition("?")
        if method != "GET" or path != "/v1/models" or len(query) > 4096:
            return False
        return all(k in ("after_id", "pageToken", "cursor")
                   for k, _ in urllib.parse.parse_qsl(query, keep_blank_values=True))

    def do_OPTIONS(self):
        method = self.headers.get("Access-Control-Request-Method", "POST")
        self.reply(204 if self.valid(method) else 403)

    def authorize(self):
        if not self.valid(self.command):
            self.reply(403)
            return None
        claude = self.server.route == "messages"
        supplied = self.headers.get("x-api-key" if claude else "Authorization", "")
        expected = ("" if claude else "Bearer ") + self.server.token
        if not secrets.compare_digest(supplied.encode(), expected.encode()):
            self.reply(401)
            return None
        if claude:
            return {"x-api-key": self.server.key, "anthropic-version": "2023-06-01"}
        return {"Authorization": "Bearer " + self.server.key}

    def do_GET(self):
        headers = self.authorize()
        if not headers:
            return
        target = self.server.target
        path = target.path[:-len(self.server.route)] + self.path[len("/v1/"):]
        upstream = http.client.HTTPSConnection(target.hostname, target.port or 443, timeout=20)
        status, data = 502, None
        try:
            upstream.request("GET", path, headers=headers)
            response = upstream.getresponse()
            if response.status == 200:
                raw = response.read(4 * LIMIT + 1)
                if len(raw) <= 4 * LIMIT:
                    data = json.loads(raw)
            elif 400 <= response.status < 600:
                status = response.status
        except (OSError, ValueError, http.client.HTTPException):
            pass
        finally:
            upstream.close()
        if self.server.ark_enabled and "?" not in self.path:
            try:
                extra = ark_endpoints(self.server.project)
                if not isinstance(data, dict) or not isinstance(data.get("data"), list):
                    data = {"data": [], "bridge_model_error": True}
                data["data"].extend(extra)
            except Exception:
                if isinstance(data, dict):
                    data["bridge_endpoint_error"] = True
                print("方舟接入点查询失败，请检查 SDK、环境变量、项目和 ListEndpoints 权限。")
        if data is None:
            return self.reply(status)
        self.reply(200)
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode())

    def do_POST(self):
        headers = self.authorize()
        if not headers:
            return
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
        headers["Content-Type"] = "application/json"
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
    parser = argparse.ArgumentParser()
    parser.add_argument("--ark-endpoints", action="store_true", help="附带查询北京区火山方舟推理接入点")
    parser.add_argument("--project", help="方舟项目名")
    args = parser.parse_args()
    target = urllib.parse.urlsplit(input("供应商完整 HTTPS 接口地址（含 /chat/completions、/responses 或 /messages）: ").strip())
    route = next((r for r in ("chat/completions", "responses", "messages") if target.path.endswith("/" + r)), None)
    if (target.scheme != "https" or not target.hostname or target.username is not None
            or target.query or target.fragment or not route):
        raise SystemExit("地址无效，请填写不含凭据和查询参数的完整 HTTPS 地址。")
    if args.ark_endpoints and target.hostname != "ark.cn-beijing.volces.com":
        raise SystemExit("--ark-endpoints 仅限北京区火山方舟官方地址。")
    print("请核对上游域名", target.hostname)
    key = getpass.getpass("供应商 API Key（输入不回显）: ").strip()
    if not key or not key.isascii() or not key.isprintable():
        raise SystemExit("无效密钥")
    with ThreadingHTTPServer(("127.0.0.1", 18761), Bridge) as server:
        server.ark_enabled, server.project = args.ark_endpoints, args.project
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
