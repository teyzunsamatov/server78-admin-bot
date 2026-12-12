from __future__ import annotations

import asyncio
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from bot.main import run as bot_run

PORT = 7860


class HealthHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write("OK — server 78 admin bot is alive".encode("utf-8"))

    def log_message(self, *args: object) -> None:
        return


def start_health_server() -> None:
    server = ThreadingHTTPServer(("0.0.0.0", PORT), HealthHandler)
    threading.Thread(target=server.serve_forever, daemon=True).start()


if __name__ == "__main__":
    # Hugging Face Spaces ждёт, что контейнер слушает порт 7860.
    # Держим порт открытым, пока бот работает в режиме polling.
    start_health_server()
    asyncio.run(bot_run())
