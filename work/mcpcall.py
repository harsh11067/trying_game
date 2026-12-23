#!/usr/bin/env python3
"""Minimal MCP stdio client: launch the registered Blender bridge (uvx mcp-for-blender),
initialize, then call one tool. Usage:
  mcpcall.py list
  mcpcall.py <tool> '<json args>'
  mcpcall.py <tool> @file.json      (args from a file)
  mcpcall.py exec path/to/script.py (shorthand for execute_blender_code)
"""
import json, os, subprocess, sys, threading, queue

env = dict(os.environ, BLENDER_HOST="127.0.0.1", BLENDER_PORT="9876")
proc = subprocess.Popen(["uvx", "mcp-for-blender"], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                        stderr=subprocess.DEVNULL, env=env, text=True, bufsize=1)
q = queue.Queue()
threading.Thread(target=lambda: [q.put(l) for l in proc.stdout], daemon=True).start()

def send(msg):
    proc.stdin.write(json.dumps(msg) + "\n"); proc.stdin.flush()

def wait(i, timeout):
    while True:
        line = q.get(timeout=timeout)
        try: m = json.loads(line)
        except Exception: continue
        if m.get("id") == i: return m

send({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
    "protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "probe", "version": "1"}}})
init = wait(1, 90)
send({"jsonrpc": "2.0", "method": "notifications/initialized"})

tool = sys.argv[1]
if tool == "list":
    send({"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
    r = wait(2, 60)
    print("server:", init["result"]["serverInfo"])
    print("tools:", ", ".join(t["name"] for t in r["result"]["tools"]))
else:
    if tool == "exec":
        args = {"code": open(sys.argv[2]).read(), "user_prompt": os.environ.get("UPROMPT", "")}
        tool = "execute_blender_code"
    else:
        raw = sys.argv[2] if len(sys.argv) > 2 else "{}"
        args = json.load(open(raw[1:])) if raw.startswith("@") else json.loads(raw)
    send({"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": tool, "arguments": args}})
    r = wait(3, float(os.environ.get("MCP_TIMEOUT", "600")))
    if "error" in r: print("ERROR", json.dumps(r["error"])); sys.exit(1)
    for c in r["result"].get("content", []):
        if c.get("type") == "text": print(c["text"])
        else: print(f"[{c.get('type')} content]")
    if r["result"].get("isError"): sys.exit(1)
proc.terminate()
