"""Tell the agent office what your agents are doing. Standard library only.

    from agent_office import Office
    office = Office()

    with office.agent("Researcher") as a:      # done at the end, error if it raises
        a.working("Searching for sources", tool="web")
        a.thinking("Comparing results")

If the office is not running, calls do nothing, so it is safe to leave in.
"""
import functools
import json
import os
import urllib.request


class Agent:
    def __init__(self, office, name, role=None):
        self.office, self.name, self.role = office, name, role

    def status(self, status, task=None, tool=None):
        self.office.send(agent=self.name, role=self.role, status=status, task=task, tool=tool)

    def working(self, task=None, tool=None): self.status("working", task, tool)
    def thinking(self, task=None): self.status("thinking", task)
    def waiting(self, task="Needs your answer"): self.status("waiting", task)
    def error(self, task="Something went wrong"): self.status("error", task)
    def done(self, task="Done"): self.status("done", task)
    def idle(self): self.status("idle")
    def leave(self): self.status("gone")

    def __enter__(self):
        self.thinking("Starting")
        return self

    def __exit__(self, kind, exc, tb):
        self.error(f"{kind.__name__}: {exc}") if kind else self.done()
        return False


class Office:
    def __init__(self, url=None, timeout=0.5):
        self.url = (url or os.environ.get("AGENT_OFFICE_URL") or "http://127.0.0.1:4141").rstrip("/")
        self.timeout = timeout
        # Talk to the office directly, even when the machine uses a web proxy.
        self._open = urllib.request.build_opener(urllib.request.ProxyHandler({})).open

    def agent(self, name, role=None):
        return Agent(self, name, role)

    def track(self, name, task=None):
        """Decorator: the agent works while the function runs."""
        def wrap(fn):
            @functools.wraps(fn)
            def inner(*args, **kwargs):
                with self.agent(name) as a:
                    a.working(task or fn.__name__.replace("_", " "))
                    return fn(*args, **kwargs)
            return inner
        return wrap

    def send(self, **event):
        data = json.dumps({k: v for k, v in event.items() if v is not None}).encode()
        req = urllib.request.Request(self.url + "/api/events", data, {"Content-Type": "application/json"})
        try:
            self._open(req, timeout=self.timeout).close()
            return True
        except (OSError, ValueError):
            return False
